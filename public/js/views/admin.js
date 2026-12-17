import { api } from '../api.js';
import { h, mount, toast } from '../util.js';

const ROLES = [['student', 'Uczeń'], ['teacher', 'Nauczyciel'], ['homeroom', 'Wychowawca'], ['admin', 'Administrator']];

export async function adminView({ user }) {
  const body = h('div', {});
  const tabs = h('div', { class: 'actions' });
  const sections = {
    pending: ['Oczekujące', pendingTab],
    users: ['Użytkownicy', usersTab],
    classes: ['Klasy', classesTab],
    add: ['Dodaj konto', addTab],
  };
  async function show(key) {
    tabs.replaceChildren(...Object.entries(sections).map(([k, [label]]) =>
      h('button', { class: k === key ? '' : 'secondary', onclick: () => show(k) }, label)));
    body.replaceChildren(h('p', { class: 'muted' }, 'Ładowanie…'));
    try { body.replaceChildren(await sections[key][1](() => show(key), user)); } catch (e) { body.replaceChildren(h('p', { class: 'error' }, e.message)); }
  }
  await show('pending');
  return h('div', {}, h('h1', {}, '🛠️ Panel administratora'), tabs, body);
}

const classSelect = (classes, selected) =>
  h('select', {}, h('option', { value: '' }, '— brak klasy —'), classes.map((c) => h('option', { value: c.id, selected: c.id === selected }, c.name)));
const roleSelect = (selected) => h('select', {}, ROLES.map(([v, l]) => h('option', { value: v, selected: v === selected }, l)));

async function pendingTab(reload) {
  const [{ users }, { classes }] = await Promise.all([api('/admin/pending'), api('/classes')]);
  if (!users.length) return h('p', { class: 'card muted' }, 'Brak oczekujących próśb o konto. 🎉');
  return h('div', {}, users.map((u) => {
    const guess = classes.find((c) => c.name.toLowerCase() === (u.requestedClass || '').toLowerCase());
    const role = roleSelect('student');
    const cls = classSelect(classes, guess ? guess.id : null);
    return h('div', { class: 'card' },
      h('strong', {}, `${u.firstName} ${u.lastName}`), h('div', { class: 'muted' }, `${u.email} · klasa podana we wniosku: ${u.requestedClass}`),
      h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Ranga'), role), h('div', {}, h('label', {}, 'Klasa'), cls)),
      h('div', { class: 'actions' },
        h('button', { onclick: async () => {
          try { await api(`/admin/users/${u.id}/approve`, { method: 'POST', body: { role: role.value, classId: cls.value || null } }); toast('Zaakceptowano – wysłano e-mail'); reload(); }
          catch (ex) { toast(ex.message, 'err'); }
        } }, 'Akceptuj'),
        h('button', { class: 'danger', onclick: async () => {
          if (!confirm('Odrzucić prośbę?')) return;
          await api(`/admin/users/${u.id}/reject`, { method: 'POST' }); reload();
        } }, 'Odrzuć')));
  }));
}

async function usersTab(reload, me) {
  const [{ users }, { classes }] = await Promise.all([api('/admin/users'), api('/classes')]);
  return h('div', { class: 'card table-wrap' }, h('table', {},
    h('thead', {}, h('tr', {}, ['Osoba', 'Ranga', 'Klasa', ''].map((t) => h('th', {}, t)))),
    h('tbody', {}, users.map((u) => {
      const role = roleSelect(u.role); const cls = classSelect(classes, u.classId);
      return h('tr', {},
        h('td', {}, h('a', { href: `#/profile/${u.id}` }, `${u.lastName} ${u.firstName}`), h('div', { class: 'muted' }, u.email)),
        h('td', {}, role), h('td', {}, cls),
        h('td', {}, h('button', { class: 'small', onclick: async () => {
          try { await api(`/admin/users/${u.id}`, { method: 'PATCH', body: { role: role.value, classId: cls.value || null } }); toast('Zapisano'); } catch (ex) { toast(ex.message, 'err'); }
        } }, 'Zapisz'), ' ',
        u.id !== me.id && h('button', { class: 'danger small', onclick: async () => {
          if (!confirm(`Usunąć konto ${u.firstName} ${u.lastName}? Tej operacji nie można cofnąć.`)) return;
          await api(`/admin/users/${u.id}`, { method: 'DELETE' }); reload();
        } }, 'Usuń')));
    }))));
}

async function classesTab(reload) {
  const { classes } = await api('/classes');
  const name = h('input', { required: true, maxlength: 20, placeholder: 'np. 3A' });
  return h('div', {},
    h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      try { await api('/classes', { method: 'POST', body: { name: name.value } }); reload(); } catch (ex) { toast(ex.message, 'err'); }
    } }, h('label', {}, 'Nowa klasa'), h('div', { class: 'row' }, name, h('button', { type: 'submit' }, 'Dodaj klasę'))),
    h('div', { class: 'card' }, classes.length ? h('ul', { class: 'list' }, classes.map((c) => h('li', {},
      h('a', { class: 'grow', href: `#/class/${c.id}` }, `${c.name}`), h('span', { class: 'muted' }, `${c.students} uczniów`),
      h('button', { class: 'danger small', onclick: async () => {
        if (!confirm(`Usunąć klasę ${c.name}? Uczniowie zostaną bez klasy.`)) return;
        await api(`/classes/${c.id}`, { method: 'DELETE' }); reload();
      } }, 'Usuń')))) : h('p', { class: 'muted' }, 'Brak klas.')));
}

async function addTab(reload) {
  const { classes } = await api('/classes');
  const f = {
    firstName: h('input', { required: true }), lastName: h('input', { required: true }),
    email: h('input', { type: 'email', required: true }), password: h('input', { required: true, minlength: 8, placeholder: 'min. 8 znaków' }),
    role: roleSelect('student'), classId: classSelect(classes, null),
  };
  return h('form', { class: 'card', onsubmit: async (e) => {
    e.preventDefault();
    try { await api('/admin/users', { method: 'POST', body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) }); toast('Konto utworzone'); reload(); }
    catch (ex) { toast(ex.message, 'err'); }
  } },
    h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Imię'), f.firstName), h('div', {}, h('label', {}, 'Nazwisko'), f.lastName)),
    h('label', {}, 'E-mail'), f.email, h('label', {}, 'Hasło początkowe'), f.password,
    h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Ranga'), f.role), h('div', {}, h('label', {}, 'Klasa'), f.classId)),
    h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Utwórz konto')));
}
