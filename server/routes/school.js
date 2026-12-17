// Zakładka "Klasa": lista uczniów, oceny, ranking (podium wg średniej)
const express = require('express');
const db = require('../db');
const { hashPassword, requireLogin } = require('../auth');

const router = express.Router();
const clean = (v, max = 100) => String(v ?? '').trim().slice(0, max);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const avatarUrl = (a) => (a ? `/uploads/${a}` : null);

// Kto może zobaczyć klasę: admin – każdą, uczeń/wychowawca – własną
function canView(user, classId) {
  if (user.role === 'admin') return true;
  return ['student', 'homeroom'].includes(user.role) && user.class_id === classId;
}
// Kto może edytować klasę (uczniowie, oceny): admin i wychowawca tej klasy
function canEdit(user, classId) {
  return user.role === 'admin' || (user.role === 'homeroom' && user.class_id === classId);
}

function classGuard(edit) {
  return (req, res, next) => {
    const classId = Number(req.params.id);
    const cls = db.prepare('SELECT * FROM classes WHERE id = ?').get(classId);
    if (!cls) return res.status(404).json({ error: 'Nie ma takiej klasy.' });
    const ok = edit ? canEdit(req.user, classId) : canView(req.user, classId);
    if (!ok) return res.status(403).json({ error: 'Brak dostępu do tej klasy.' });
    req.cls = cls;
    next();
  };
}

const weightedAvg = (grades) => {
  const w = grades.reduce((s, g) => s + g.weight, 0);
  return w ? grades.reduce((s, g) => s + g.value * g.weight, 0) / w : null;
};

function studentsWithAverages(classId) {
  const students = db.prepare(`SELECT id, first_name, last_name, avatar FROM users
    WHERE class_id = ? AND role = 'student' AND status = 'active' ORDER BY last_name, first_name`).all(classId);
  const grades = db.prepare(`SELECT g.* FROM grades g JOIN users u ON u.id = g.student_id WHERE u.class_id = ?`).all(classId);
  return students.map((s) => {
    const mine = grades.filter((g) => g.student_id === s.id);
    return { id: s.id, firstName: s.first_name, lastName: s.last_name, avatar: avatarUrl(s.avatar), average: weightedAvg(mine), grades: mine };
  });
}

// Podstawowe dane klasy + podium (3 najlepszych wg średniej ważonej)
router.get('/class/:id', requireLogin, classGuard(false), (req, res) => {
  const list = studentsWithAverages(req.cls.id);
  const podium = list.filter((s) => s.average !== null).sort((a, b) => b.average - a.average).slice(0, 3)
    .map((s, i) => ({ place: i + 1, id: s.id, firstName: s.firstName, lastName: s.lastName, avatar: s.avatar }));
  const homeroom = db.prepare("SELECT first_name, last_name FROM users WHERE role = 'homeroom' AND class_id = ? AND status = 'active'").get(req.cls.id);
  res.json({
    class: { id: req.cls.id, name: req.cls.name },
    homeroom: homeroom ? `${homeroom.first_name} ${homeroom.last_name}` : null,
    canEdit: canEdit(req.user, req.cls.id),
    students: list.map((s) => ({ id: s.id, firstName: s.firstName, lastName: s.lastName, avatar: s.avatar })),
    podium,
  });
});

// Oceny: uczeń widzi swoje, edytujący – wszystkich uczniów klasy ze średnimi
router.get('/class/:id/grades', requireLogin, classGuard(false), (req, res) => {
  const list = studentsWithAverages(req.cls.id);
  if (canEdit(req.user, req.cls.id)) return res.json({ editable: true, students: list });
  const me = list.find((s) => s.id === req.user.id);
  res.json({ editable: false, students: me ? [me] : [] });
});

router.post('/class/:id/grades', requireLogin, classGuard(true), (req, res) => {
  const studentId = Number(req.body.studentId);
  const subject = clean(req.body.subject, 60);
  const value = Number(req.body.value);
  const weight = Number(req.body.weight) || 1;
  if (!subject) return res.status(400).json({ error: 'Podaj przedmiot.' });
  if (!(value >= 1 && value <= 6)) return res.status(400).json({ error: 'Ocena musi być w zakresie 1–6.' });
  if (!Number.isInteger(weight) || weight < 1 || weight > 10) return res.status(400).json({ error: 'Waga 1–10.' });
  const st = db.prepare("SELECT id FROM users WHERE id = ? AND class_id = ? AND role = 'student'").get(studentId, req.cls.id);
  if (!st) return res.status(400).json({ error: 'Ten uczeń nie należy do klasy.' });
  db.prepare('INSERT INTO grades (student_id, subject, value, weight, description, created_by) VALUES (?, ?, ?, ?, ?, ?)')
    .run(studentId, subject, value, weight, clean(req.body.description, 200) || null, req.user.id);
  res.status(201).json({ ok: true });
});

router.delete('/class/:id/grades/:gradeId', requireLogin, classGuard(true), (req, res) => {
  db.prepare(`DELETE FROM grades WHERE id = ? AND student_id IN (SELECT id FROM users WHERE class_id = ?)`).run(req.params.gradeId, req.cls.id);
  res.json({ ok: true });
});

// Wychowawca (lub admin) dodaje ucznia do klasy: istniejące konto albo tworzy nowe
router.post('/class/:id/students', requireLogin, classGuard(true), (req, res) => {
  const email = clean(req.body.email, 200).toLowerCase();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Podaj poprawny e-mail ucznia.' });
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (existing) {
    if (existing.role !== 'student' || existing.status !== 'active') return res.status(400).json({ error: 'To konto nie jest aktywnym kontem ucznia.' });
    db.prepare('UPDATE users SET class_id = ? WHERE id = ?').run(req.cls.id, existing.id);
    return res.json({ ok: true, created: false });
  }
  const firstName = clean(req.body.firstName, 60);
  const lastName = clean(req.body.lastName, 60);
  const password = String(req.body.password || '');
  if (!firstName || !lastName) return res.status(400).json({ error: 'Takiego konta nie ma – podaj imię i nazwisko, aby je utworzyć.' });
  if (password.length < 8) return res.status(400).json({ error: 'Hasło początkowe musi mieć co najmniej 8 znaków.' });
  db.prepare(`INSERT INTO users (email, password_hash, first_name, last_name, role, status, class_id)
              VALUES (?, ?, ?, ?, 'student', 'active', ?)`).run(email, hashPassword(password), firstName, lastName, req.cls.id);
  res.status(201).json({ ok: true, created: true });
});

router.delete('/class/:id/students/:userId', requireLogin, classGuard(true), (req, res) => {
  db.prepare("UPDATE users SET class_id = NULL WHERE id = ? AND class_id = ? AND role = 'student'").run(req.params.userId, req.cls.id);
  res.json({ ok: true });
});

module.exports = router;
