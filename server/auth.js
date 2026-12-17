const crypto = require('crypto');
const db = require('./db');

const SESSION_DAYS = 7;
const TEACHER_ROLES = ['admin', 'teacher', 'homeroom'];

const ROLE_LABELS = {
  admin: 'Administrator',
  teacher: 'Nauczyciel',
  homeroom: 'Wychowawca',
  student: 'Uczeń',
};

// --- hasła (scrypt wbudowany w Node, bez zewnętrznych bibliotek) ---
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const [saltHex, hashHex] = String(stored).split(':');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return crypto.timingSafeEqual(actual, expected);
}

// --- sesje (cookie "sid") ---
function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function createSession(res, userId) {
  const sid = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + SESSION_DAYS * 24 * 3600 * 1000;
  db.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').run(sid, userId, expires);
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`);
}

function destroySession(req, res) {
  const sid = parseCookies(req.headers.cookie).sid;
  if (sid) db.prepare('DELETE FROM sessions WHERE id = ?').run(sid);
  res.setHeader('Set-Cookie', 'sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
}

// Middleware: wczytuje zalogowanego użytkownika do req.user (albo null)
function loadUser(req, _res, next) {
  req.user = null;
  const sid = parseCookies(req.headers.cookie).sid;
  if (sid) {
    const row = db.prepare(`
      SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.id = ? AND s.expires_at > ? AND u.status = 'active'`).get(sid, Date.now());
    if (row) req.user = row;
  }
  next();
}

const requireLogin = (req, res, next) =>
  req.user ? next() : res.status(401).json({ error: 'Zaloguj się.' });

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return res.status(401).json({ error: 'Zaloguj się.' });
  if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'Brak uprawnień.' });
  next();
};

const isTeacherRole = (role) => TEACHER_ROLES.includes(role);

// Dane użytkownika, które wolno wysłać do przeglądarki (bez hasła)
function publicUser(u) {
  if (!u) return null;
  const cls = u.class_id ? db.prepare('SELECT name FROM classes WHERE id = ?').get(u.class_id) : null;
  return {
    id: u.id,
    email: u.email,
    firstName: u.first_name,
    lastName: u.last_name,
    role: u.role,
    roleLabel: ROLE_LABELS[u.role] || u.role,
    status: u.status,
    classId: u.class_id,
    className: cls ? cls.name : null,
    avatar: u.avatar ? `/uploads/${u.avatar}` : null,
  };
}

// Prosty limiter w pamięci (np. ochrona logowania przed zgadywaniem haseł)
function rateLimit({ windowMs, max, keyFn = (req) => req.ip }) {
  const hits = new Map();
  return (req, res, next) => {
    const key = keyFn(req);
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= max) return res.status(429).json({ error: 'Za dużo prób. Spróbuj później.' });
    arr.push(now);
    hits.set(key, arr);
    next();
  };
}

module.exports = {
  hashPassword, verifyPassword, createSession, destroySession, loadUser,
  requireLogin, requireRole, isTeacherRole, publicUser, rateLimit, ROLE_LABELS, TEACHER_ROLES,
};
