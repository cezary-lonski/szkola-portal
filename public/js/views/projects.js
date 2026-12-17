import { api } from '../api.js';
import { h, formatDate, toast } from '../util.js';

// Zakładka "Projekt szkolny": lista projektów, które nauczyciele/administrator publikują dla uczniów
export async function projectsView({ user, refresh }) {
  const canPost = user.role !== 'student';
  const { projects } = await api('/projects');

  let form = null;
  if (canPost) {
    const f = {
      title: h('input', { required: true, maxlength: 150 }),
      deadline: h('input', { type: 'date' }),
      link: h('input', { type: 'url', placeholder: 'https://…' }),
      description: h('textarea', { required: true, maxlength: 5000 }),
    };
    form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api('/projects', { method: 'POST', body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) });
        toast('Projekt dodany'); refresh();
      } catch (ex) { toast(ex.message, 'err'); }
    } },
      h('h3', {}, 'Dodaj projekt'),
      h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Tytuł'), f.title), h('div', {}, h('label', {}, 'Termin'), f.deadline)),
      h('label', {}, 'Link (opcjonalnie)'), f.link,
      h('label', {}, 'Opis'), f.description,
      h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Dodaj')));
  }

  return h('div', {},
    h('h1', {}, '🧩 Projekt szkolny'),
    form,
    projects.length ? projects.map((p) => h('div', { class: 'card' },
      h('h3', {}, p.title),
      p.deadline && h('p', {}, h('span', { class: 'badge' }, `Termin: ${formatDate(p.deadline)}`)),
      h('p', {}, p.description),
      p.link && h('p', {}, h('a', { href: p.link, target: '_blank', rel: 'noopener noreferrer' }, 'Otwórz link')),
      h('span', { class: 'muted' }, `${p.authorName}, ${formatDate(p.createdAt)} `),
      (p.authorId === user.id || user.role === 'admin') && h('button', { class: 'danger small', onclick: async () => {
        if (!confirm('Usunąć ten projekt?')) return;
        await api(`/projects/${p.id}`, { method: 'DELETE' }); refresh();
      } }, 'Usuń')))
      : h('p', { class: 'muted' }, 'Nie dodano jeszcze żadnego projektu.'));
}
