require('./env');
const express = require('express');
const path = require('path');
const db = require('./db');
const { hashPassword, loadUser } = require('./auth');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));

// podstawowe nagłówki bezpieczeństwa
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  next();
});

app.use(loadUser);

// API
app.use('/api/auth', require('./routes/auth'));
app.use('/api', require('./routes/admin'));
app.use('/api', require('./routes/content'));
app.use('/api', require('./routes/school'));
app.use('/api', require('./routes/generators'));
app.use('/api', (_req, res) => res.status(404).json({ error: 'Nie ma takiego adresu API.' }));

// pliki
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), { index: false }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.status && err.status < 500 ? 'Nieprawidłowe żądanie.' : 'Błąd serwera.' });
});

// Konto administratora z pliku .env (tworzone tylko jeśli jeszcze nie istnieje)
function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || !password) return console.warn('Brak ADMIN_EMAIL/ADMIN_PASSWORD – pomijam tworzenie administratora.');
  if (db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)) return;
  db.prepare(`INSERT INTO users (email, password_hash, first_name, last_name, role, status)
              VALUES (?, ?, ?, ?, 'admin', 'active')`)
    .run(email, hashPassword(password), process.env.ADMIN_FIRST_NAME || 'Admin', process.env.ADMIN_LAST_NAME || 'Szkoły');
  console.log(`Utworzono konto administratora: ${email}`);
}
seedAdmin();
// sprzątanie wygasłych sesji
db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`Portal szkoły działa na http://localhost:${port}`));
