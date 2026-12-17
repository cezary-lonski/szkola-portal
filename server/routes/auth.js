const express = require('express');
const db = require('../db');
const { hashPassword, verifyPassword, createSession, destroySession, publicUser, rateLimit } = require('../auth');
const { sendMail } = require('../mail');

const router = express.Router();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const clean = (v, max = 100) => String(v ?? '').trim().slice(0, max);
const normEmail = (v) => clean(v, 200).toLowerCase();

// Krok 1 logowania: wpisujesz e-mail, a my mówimy co dalej (hasło / brak konta / oczekiwanie)
router.post('/check', rateLimit({ windowMs: 60_000, max: 30 }), (req, res) => {
  const email = normEmail(req.body.email);
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Podaj poprawny adres e-mail.' });
  const u = db.prepare('SELECT status FROM users WHERE email = ?').get(email);
  res.json({ status: u ? u.status : 'none' });
});

router.post('/login', rateLimit({ windowMs: 15 * 60_000, max: 10, keyFn: (r) => `${r.ip}|${normEmail(r.body?.email)}` }), (req, res) => {
  const email = normEmail(req.body.email);
  const u = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!u || !verifyPassword(String(req.body.password || ''), u.password_hash)) {
    return res.status(401).json({ error: 'Nieprawidłowy e-mail lub hasło.' });
  }
  if (u.status === 'pending') return res.status(403).json({ code: 'pending', error: 'Twoje konto czeka na akceptację administratora.' });
  if (u.status === 'rejected') return res.status(403).json({ code: 'rejected', error: 'Twoja prośba o konto została odrzucona.' });
  createSession(res, u.id);
  res.json({ user: publicUser(u) });
});

router.post('/logout', (req, res) => {
  destroySession(req, res);
  res.json({ ok: true });
});

// Prośba o konto -> trafia na listę oczekujących u administratorów
router.post('/register', rateLimit({ windowMs: 60 * 60_000, max: 10 }), async (req, res) => {
  const email = normEmail(req.body.email);
  const firstName = clean(req.body.firstName, 60);
  const lastName = clean(req.body.lastName, 60);
  const requestedClass = clean(req.body.className, 20);
  const password = String(req.body.password || '');

  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Podaj poprawny adres e-mail.' });
  if (!firstName || !lastName) return res.status(400).json({ error: 'Podaj imię i nazwisko.' });
  if (!requestedClass) return res.status(400).json({ error: 'Podaj klasę (nauczyciele mogą wpisać „-”).' });
  if (password.length < 8) return res.status(400).json({ error: 'Hasło musi mieć co najmniej 8 znaków.' });
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) {
    return res.status(409).json({ error: 'Konto z tym adresem już istnieje lub czeka na akceptację.' });
  }

  db.prepare(`INSERT INTO users (email, password_hash, first_name, last_name, role, status, requested_class)
              VALUES (?, ?, ?, ?, 'student', 'pending', ?)`)
    .run(email, hashPassword(password), firstName, lastName, requestedClass);

  // powiadom administratorów
  const admins = db.prepare("SELECT email FROM users WHERE role = 'admin' AND status = 'active'").all();
  for (const a of admins) {
    sendMail(a.email, 'Nowa prośba o konto w portalu szkoły',
      `${firstName} ${lastName} (${email}, klasa: ${requestedClass}) prosi o utworzenie konta.\nZaakceptuj w panelu administratora → Oczekujące.`);
  }
  res.status(201).json({ ok: true });
});

router.get('/me', (req, res) => res.json({ user: publicUser(req.user) }));

module.exports = router;
