const express = require('express');
const db = require('../db');
const { hashPassword, requireLogin, requireRole, publicUser } = require('../auth');
const { sendMail } = require('../mail');

const router = express.Router();
const ROLES = ['admin', 'teacher', 'homeroom', 'student'];
const clean = (v, max = 100) => String(v ?? '').trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---- klasy (lista widoczna dla zalogowanych, zarządzanie tylko admin) ----
router.get('/classes', requireLogin, (_req, res) => {
  res.json({ classes: db.prepare(`
    SELECT c.id, c.name, (SELECT COUNT(*) FROM users u WHERE u.class_id = c.id AND u.role = 'student') AS students
    FROM classes c ORDER BY c.name`).all() });
});

router.post('/classes', requireRole('admin'), (req, res) => {
  const name = clean(req.body.name, 20);
  if (!name) return res.status(400).json({ error: 'Podaj nazwę klasy.' });
  try {
    const r = db.prepare('INSERT INTO classes (name) VALUES (?)').run(name);
    res.status(201).json({ id: Number(r.lastInsertRowid), name });
  } catch {
    res.status(409).json({ error: 'Taka klasa już istnieje.' });
  }
});

router.delete('/classes/:id', requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM classes WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---- panel administratora ----
const admin = express.Router();
admin.use(requireRole('admin'));

admin.get('/pending', (_req, res) => {
  const rows = db.prepare("SELECT * FROM users WHERE status = 'pending' ORDER BY created_at").all();
  res.json({ users: rows.map((u) => ({ ...publicUser(u), requestedClass: u.requested_class, createdAt: u.created_at })) });
});

admin.post('/users/:id/approve', async (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Nie ma takiego użytkownika.' });
  const role = ROLES.includes(req.body.role) ? req.body.role : 'student';
  const classId = req.body.classId ? Number(req.body.classId) : null;
  if (classId && !db.prepare('SELECT 1 FROM classes WHERE id = ?').get(classId)) return res.status(400).json({ error: 'Nie ma takiej klasy.' });
  db.prepare("UPDATE users SET status = 'active', role = ?, class_id = ? WHERE id = ?").run(role, classId, u.id);
  await sendMail(u.email, 'Twoje konto w portalu szkoły zostało zaakceptowane',
    `Cześć ${u.first_name}!\n\nTwoje konto zostało zaakceptowane. Możesz się zalogować na ${process.env.BASE_URL || ''} używając tego adresu e-mail i hasła ustawionego przy rejestracji.`);
  res.json({ ok: true });
});

admin.post('/users/:id/reject', async (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Nie ma takiego użytkownika.' });
  db.prepare("UPDATE users SET status = 'rejected' WHERE id = ?").run(u.id);
  await sendMail(u.email, 'Prośba o konto w portalu szkoły', `Cześć ${u.first_name}, Twoja prośba o konto została odrzucona. Skontaktuj się z administratorem.`);
  res.json({ ok: true });
});

admin.get('/users', (_req, res) => {
  const rows = db.prepare("SELECT * FROM users WHERE status = 'active' ORDER BY last_name, first_name").all();
  res.json({ users: rows.map(publicUser) });
});

// Administrator dodaje konto bezpośrednio (od razu aktywne)
admin.post('/users', (req, res) => {
  const email = clean(req.body.email, 200).toLowerCase();
  const firstName = clean(req.body.firstName, 60);
  const lastName = clean(req.body.lastName, 60);
  const password = String(req.body.password || '');
  const role = ROLES.includes(req.body.role) ? req.body.role : 'student';
  const classId = req.body.classId ? Number(req.body.classId) : null;
  if (!EMAIL_RE.test(email) || !firstName || !lastName) return res.status(400).json({ error: 'Uzupełnij e-mail, imię i nazwisko.' });
  if (password.length < 8) return res.status(400).json({ error: 'Hasło musi mieć co najmniej 8 znaków.' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'Taki e-mail już istnieje.' });
  const r = db.prepare(`INSERT INTO users (email, password_hash, first_name, last_name, role, status, class_id)
                        VALUES (?, ?, ?, ?, ?, 'active', ?)`).run(email, hashPassword(password), firstName, lastName, role, classId);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

admin.patch('/users/:id', (req, res) => {
  const u = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!u) return res.status(404).json({ error: 'Nie ma takiego użytkownika.' });
  const role = ROLES.includes(req.body.role) ? req.body.role : u.role;
  if (u.id === req.user.id && role !== 'admin') return res.status(400).json({ error: 'Nie możesz odebrać sobie rangi administratora.' });
  const classId = 'classId' in req.body ? (req.body.classId ? Number(req.body.classId) : null) : u.class_id;
  db.prepare('UPDATE users SET role = ?, class_id = ? WHERE id = ?').run(role, classId, u.id);
  res.json({ ok: true });
});

admin.delete('/users/:id', (req, res) => {
  if (Number(req.params.id) === req.user.id) return res.status(400).json({ error: 'Nie możesz usunąć własnego konta.' });
  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.use('/admin', admin);
module.exports = router;
