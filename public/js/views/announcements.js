import { api } from '../api.js';
import { h, formatDate, toast, CATEGORY_LABELS } from '../util.js';

export async function announcementsView({ user, refresh }) {
  const canPost = user.role !== 'student';
  const { announcements } = await api('/announcements');

  let form = null;
  if (canPost) {
    const title = h('input', { required: true, maxlength: 150 });
    const body = h('textarea', { required: true, maxlength: 5000 });
    const cat = h('select', {}, Object.entries(CATEGORY_LABELS).map(([v, l]) => h('option', { value: v }, l)));
    form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api('/announcements', { method: 'POST', body: { title: title.value, body: body.value, category: cat.value } });
        toast('Ogłoszenie dodane'); refresh();
      } catch (ex) { toast(ex.message, 'err'); }
    } },
      h('h3', {}, 'Dodaj ogłoszenie'),
      h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Tytuł'), title), h('div', {}, h('label', {}, 'Kategoria'), cat)),
      h('label', {}, 'Treść'), body,
      h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Opublikuj')));
  }

  return h('div', {},
    h('h1', {}, '📢 Ogłoszenia'),
    form,
    announcements.length ? announcements.map((a) => h('div', { class: 'card' },
      h('span', { class: `badge ${a.category}` }, CATEGORY_LABELS[a.category]), ' ', h('strong', {}, a.title),
      h('p', {}, a.body),
      h('span', { class: 'muted' }, `${a.authorName}, ${formatDate(a.createdAt)} `),
      (a.authorId === user.id || user.role === 'admin') && h('button', { class: 'danger small', onclick: async () => {
        if (!confirm('Usunąć to ogłoszenie?')) return;
        await api(`/announcements/${a.id}`, { method: 'DELETE' }); refresh();
      } }, 'Usuń')))
      : h('p', { class: 'muted' }, 'Na razie brak ogłoszeń.'));
}
