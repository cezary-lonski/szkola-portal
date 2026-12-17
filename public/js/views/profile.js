import { api } from '../api.js';
import { h, avatar, formatDate, toast } from '../util.js';

export async function profileView({ params, user, refresh }) {
  const { user: p, quizzes } = await api(`/users/${params[0] || user.id}/profile`);
  const isMe = p.id === user.id;

  let upload = null;
  if (isMe) {
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp' });
    upload = h('div', { class: 'no-print' },
      h('label', {}, 'Zmień zdjęcie profilowe (JPG/PNG/WEBP, do 1 MB)'), file,
      h('div', { class: 'actions' }, h('button', { class: 'secondary small', onclick: async () => {
        if (!file.files[0]) return toast('Wybierz plik', 'err');
        const form = new FormData(); form.append('avatar', file.files[0]);
        try { await api('/me/avatar', { method: 'POST', form }); toast('Zdjęcie zapisane'); location.reload(); } catch (ex) { toast(ex.message, 'err'); }
      } }, 'Zapisz zdjęcie')));
  }

  return h('div', {},
    h('div', { class: 'card profile-head' },
      avatar(p, 'lg'),
      h('div', {},
        h('h1', {}, `${p.firstName} ${p.lastName}`),
        p.className && h('div', {}, `Klasa: `, h('strong', {}, p.className)),
        h('div', {}, `Ranga: `, h('span', { class: 'badge' }, p.roleLabel)),
        p.email && h('div', { class: 'muted' }, p.email))),
    upload && h('div', { class: 'card' }, upload),
    h('h2', {}, `Quizy (${quizzes.length})`),
    quizzes.length ? h('div', { class: 'card' }, h('ul', { class: 'list' }, quizzes.map((q) => h('li', {},
      h('a', { class: 'grow', href: `#/quiz/${q.id}` }, q.title),
      q.isPrivate ? h('span', { class: 'badge private' }, '🔒 prywatny') : null,
      h('span', { class: 'muted' }, formatDate(q.createdAt))))))
      : h('p', { class: 'muted' }, 'Brak quizów.'),
    isMe && h('a', { class: 'btn', href: '#/quiz-gen' }, '✨ Stwórz nowy quiz'));
}
