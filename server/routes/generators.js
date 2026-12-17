// Profil, zdjęcie profilowe, quizy i generatory (quiz / sprawdzian / kartkówka)
const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const db = require('../db');
const ai = require('../ai');
const { requireLogin, requireRole, publicUser, rateLimit, TEACHER_ROLES } = require('../auth');

const router = express.Router();
const UPLOADS = path.join(__dirname, '..', '..', 'uploads');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024, files: 1 } });
const aiLimit = rateLimit({ windowMs: 60 * 60_000, max: 15, keyFn: (r) => `ai|${r.user?.id}` });

// ---------- profil ----------
router.get('/users/:id/profile', requireLogin, (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id = ? AND status = 'active'").get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Nie ma takiego użytkownika.' });
  const pu = publicUser(u);
  delete pu.email;
  if (req.user.id === u.id || req.user.role === 'admin') pu.email = u.email;
  const seeAll = req.user.id === u.id || req.user.role === 'admin';
  const quizzes = db.prepare(`SELECT id, title, is_private AS isPrivate, created_at AS createdAt FROM quizzes
    WHERE owner_id = ? ${seeAll ? '' : 'AND is_private = 0'} ORDER BY created_at DESC, id DESC`).all(u.id);
  res.json({ user: pu, quizzes });
});

// zdjęcie profilowe: tylko jpg/png/webp, max 1 MB, nazwa pliku losowa
const SIGNATURES = [
  { ext: 'jpg', test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { ext: 'png', test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { ext: 'webp', test: (b) => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP' },
];

router.post('/me/avatar', requireLogin, (req, res) => {
  upload.single('avatar')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'Zdjęcie może mieć maksymalnie 1 MB.' : 'Nie udało się wgrać pliku.' });
    if (!req.file) return res.status(400).json({ error: 'Wybierz plik ze zdjęciem.' });
    const sig = SIGNATURES.find((s) => s.test(req.file.buffer));
    if (!sig) return res.status(400).json({ error: 'Dozwolone formaty: JPG, PNG, WEBP.' });
    const name = `${crypto.randomBytes(12).toString('hex')}.${sig.ext}`;
    fs.writeFileSync(path.join(UPLOADS, name), req.file.buffer);
    if (req.user.avatar) fs.rm(path.join(UPLOADS, path.basename(req.user.avatar)), { force: true }, () => {});
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(name, req.user.id);
    res.json({ avatar: `/uploads/${name}` });
  });
});

// ---------- quizy ----------
router.post('/generators/quiz', requireLogin, aiLimit, async (req, res) => {
  try {
    const quiz = await ai.generateQuiz({
      text: req.body.text, count: req.body.count, difficulty: String(req.body.difficulty || 'średni').slice(0, 20),
      title: String(req.body.title || '').trim().slice(0, 120) || undefined,
    });
    const r = db.prepare('INSERT INTO quizzes (owner_id, title, data, is_private) VALUES (?, ?, ?, ?)')
      .run(req.user.id, quiz.title, JSON.stringify(quiz.questions), req.body.isPrivate ? 1 : 0);
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  } catch (e) {
    console.error('Generator quizu:', e.message);
    res.status(502).json({ error: e.message });
  }
});

router.get('/quizzes/:id', requireLogin, (req, res) => {
  const q = db.prepare(`SELECT q.*, u.first_name, u.last_name FROM quizzes q JOIN users u ON u.id = q.owner_id WHERE q.id = ?`).get(req.params.id);
  const mine = q && (q.owner_id === req.user.id || req.user.role === 'admin');
  if (!q || (q.is_private && !mine)) return res.status(404).json({ error: 'Nie znaleziono quizu.' });
  res.json({
    quiz: {
      id: q.id, title: q.title, isPrivate: !!q.is_private, ownerId: q.owner_id, ownerName: `${q.first_name} ${q.last_name}`,
      canManage: !!mine, questions: JSON.parse(q.data),
    },
  });
});

router.patch('/quizzes/:id', requireLogin, (req, res) => {
  const q = db.prepare('SELECT owner_id FROM quizzes WHERE id = ?').get(req.params.id);
  if (!q || (q.owner_id !== req.user.id && req.user.role !== 'admin')) return res.status(404).json({ error: 'Nie znaleziono quizu.' });
  db.prepare('UPDATE quizzes SET is_private = ? WHERE id = ?').run(req.body.isPrivate ? 1 : 0, req.params.id);
  res.json({ ok: true });
});

router.delete('/quizzes/:id', requireLogin, (req, res) => {
  const q = db.prepare('SELECT owner_id FROM quizzes WHERE id = ?').get(req.params.id);
  if (!q || (q.owner_id !== req.user.id && req.user.role !== 'admin')) return res.status(404).json({ error: 'Nie znaleziono quizu.' });
  db.prepare('DELETE FROM quizzes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- sprawdziany i kartkówki (tylko nauczyciele) ----------
router.post('/generators/test', requireRole(...TEACHER_ROLES), aiLimit, async (req, res) => {
  try {
    const kind = req.body.kind === 'sprawdzian' ? 'sprawdzian' : 'kartkowka';
    const test = await ai.generateTest({
      text: req.body.text, kind, count: req.body.count, groups: Number(req.body.groups) === 2 ? 2 : 1,
      difficulty: String(req.body.difficulty || 'średni').slice(0, 20),
      title: String(req.body.title || '').trim().slice(0, 120) || undefined,
    });
    res.json({ test });
  } catch (e) {
    console.error('Generator sprawdzianu:', e.message);
    res.status(502).json({ error: e.message });
  }
});

module.exports = router;
