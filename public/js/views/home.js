import { api } from '../api.js';
import { h, formatDate, CATEGORY_LABELS } from '../util.js';

export async function homeView({ user }) {
  const { announcements } = await api('/announcements');
  const shortcuts = [
    { href: '#/announcements', t: '📢 Ogłoszenia', d: 'Konkursy, kółka, wydarzenia' },
    { href: '#/projects', t: '🧩 Projekt szkolny', d: 'Projekty i terminy' },
    { href: '#/quiz-gen', t: '🧠 Generator quizów', d: 'Wklej tekst – dostaniesz quiz' },
  ];
  if (['admin', 'homeroom', 'student'].includes(user.role)) shortcuts.splice(2, 0, { href: '#/class', t: '👥 Klasa', d: 'Uczniowie, oceny, ranking' });
  if (user.role !== 'student') shortcuts.push({ href: '#/test-gen', t: '📝 Sprawdziany i kartkówki', d: 'Generator dla nauczycieli' });

  return h('div', {},
    h('h1', {}, `Cześć, ${user.firstName}! 👋`),
    h('p', { class: 'muted' }, `Zalogowano jako: ${user.roleLabel}${user.className ? `, klasa ${user.className}` : ''}`),
    h('div', { class: 'grid' }, shortcuts.map((s) =>
      h('a', { class: 'card', href: s.href }, h('h3', {}, s.t), h('span', { class: 'muted' }, s.d)))),
    h('h2', {}, 'Najnowsze ogłoszenia'),
    announcements.length
      ? announcements.slice(0, 3).map((a) => h('div', { class: 'card' },
          h('span', { class: `badge ${a.category}` }, CATEGORY_LABELS[a.category]), ' ',
          h('strong', {}, a.title), h('p', {}, a.body.length > 220 ? `${a.body.slice(0, 220)}…` : a.body),
          h('span', { class: 'muted' }, `${a.authorName}, ${formatDate(a.createdAt)}`)))
      : h('p', { class: 'muted' }, 'Brak ogłoszeń.'));
}
