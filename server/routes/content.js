const express = require('express');
const db = require('../db');
const { requireLogin, requireRole, TEACHER_ROLES } = require('../auth');

const router = express.Router();
const clean = (v, max = 100) => String(v ?? '').trim().slice(0, max);
const CATEGORIES = ['ogolne', 'konkurs', 'kolko', 'wydarzenie'];

// ---------- Ogłoszenia (konkursy, kółka itp.) ----------
router.get('/announcements', requireLogin, (_req, res) => {
  const rows = db.prepare(`
    SELECT a.id, a.title, a.body, a.category, a.created_at AS createdAt, a.author_id AS authorId,
           u.first_name || ' ' || u.last_name AS authorName
    FROM announcements a JOIN users u ON u.id = a.author_id
    ORDER BY a.created_at DESC, a.id DESC LIMIT 100`).all();
  res.json({ announcements: rows });
});

router.post('/announcements', requireRole(...TEACHER_ROLES), (req, res) => {
  const title = clean(req.body.title, 150);
  const body = clean(req.body.body, 5000);
  const category = CATEGORIES.includes(req.body.category) ? req.body.category : 'ogolne';
  if (!title || !body) return res.status(400).json({ error: 'Podaj tytuł i treść ogłoszenia.' });
  const r = db.prepare('INSERT INTO announcements (title, body, category, author_id) VALUES (?, ?, ?, ?)').run(title, body, category, req.user.id);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

router.delete('/announcements/:id', requireRole(...TEACHER_ROLES), (req, res) => {
  const a = db.prepare('SELECT author_id FROM announcements WHERE id = ?').get(req.params.id);
  if (!a) return res.status(404).json({ error: 'Nie znaleziono ogłoszenia.' });
  if (a.author_id !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'Możesz usuwać tylko własne ogłoszenia.' });
  db.prepare('DELETE FROM announcements WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// ---------- Projekt szkolny ----------
router.get('/projects', requireLogin, (_req, res) => {
  const rows = db.prepare(`
    SELECT p.id, p.title, p.description, p.link, p.deadline, p.created_at AS createdAt, p.author_id AS authorId,
           u.first_name || ' ' || u.last_name AS authorName
    FROM projects p JOIN users u ON u.id = p.author_id
    ORDER BY p.created_at DESC, p.id DESC`).all();
  res.json({ projects: rows });
});

router.post('/projects', requireRole(...TEACHER_ROLES), (req, res) => {
  const title = clean(req.body.title, 150);
  const description = clean(req.body.description, 5000);
  const deadline = clean(req.body.deadline, 10) || null;
  let link = clean(req.body.link, 300) || null;
  if (!title || !description) return res.status(400).json({ error: 'Podaj tytuł i opis projektu.' });
  if (deadline && !/^\d{4}-\d{2}-\d{2}$/.test(deadline)) return res.status(400).json({ error: 'Termin w formacie RRRR-MM-DD.' });
  if (link && !/^https?:\/\//i.test(link)) return res.status(400).json({ error: 'Link musi zaczynać się od http:// lub https://' });
  const r = db.prepare('INSERT INTO projects (title, description, link, deadline, author_id) VALUES (?, ?, ?, ?, ?)')
    .run(title, description, link, deadline, req.user.id);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

router.delete('/projects/:id', requireRole(...TEACHER_ROLES), (req, res) => {
  const p = db.prepare('SELECT author_id FROM projects WHERE id = ?').get(req.params.id);
  if (!p) return res.status(404).json({ error: 'Nie znaleziono projektu.' });
  if (p.author_id !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'Możesz usuwać tylko własne projekty.' });
  db.prepare('DELETE FROM projects WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

module.exports = router;
