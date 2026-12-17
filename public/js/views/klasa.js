import { api } from '../api.js';
import { h, avatar, toast } from '../util.js';

const fmt = (n) => (n === null || n === undefined ? '–' : n.toFixed(2).replace('.', ','));

export async function classView({ user, refresh, params }) {
  let classId = user.classId;
  let picker = null;
  if (user.role === 'admin') {
    const { classes } = await api('/classes');
    if (!classes.length) return h('div', {}, h('h1', {}, '👥 Klasa'), h('p', { class: 'notice' }, 'Najpierw dodaj klasę w Panelu administratora → Klasy.'));
    classId = Number(params[0]) || classes[0].id;
    picker = h('select', { onchange: (e) => { location.hash = `#/class/${e.target.value}`; } },
      classes.map((c) => h('option', { value: c.id, selected: c.id === classId }, c.name)));
  }
  if (!classId) return h('div', {}, h('h1', {}, '👥 Klasa'), h('p', { class: 'notice warn' }, 'Nie jesteś jeszcze przypisany do żadnej klasy. Poproś administratora lub wychowawcę.'));

  const data = await api(`/class/${classId}`);
  const gradeData = await api(`/class/${classId}/grades`);

  return h('div', {},
    h('h1', {}, `👥 Klasa ${data.class.name}`),
    picker && h('div', { class: 'card' }, h('label', {}, 'Wybierz klasę'), picker),
    data.homeroom && h('p', { class: 'muted' }, `Wychowawca: ${data.homeroom}`),
    podium(data.podium),
    studentsCard(data, refresh),
    gradesCard(data, gradeData, refresh));
}

function podium(list) {
  if (!list.length) return h('div', { class: 'card' }, h('h2', {}, '🏆 Ranking klasy'), h('p', { class: 'muted' }, 'Ranking pojawi się, gdy uczniowie dostaną pierwsze oceny.'));
  const order = [list[1], list[0], list[2]].filter(Boolean); // 2. – 1. – 3.
  return h('div', { class: 'card' },
    h('h2', {}, '🏆 Ranking klasy (wg średniej ocen)'),
    h('div', { class: 'podium' }, order.map((s) =>
      h('div', { class: `spot p${s.place}` },
        h('a', { href: `#/profile/${s.id}` }, avatar(s, 'md')),
        h('div', { class: 'name' }, `${s.firstName} ${s.lastName}`),
        h('div', { class: 'block' }, s.place)))));
}

function studentsCard(data, refresh) {
  const classId = data.class.id;
  let addForm = null;
  if (data.canEdit) {
    const f = {
      email: h('input', { type: 'email', required: true, placeholder: 'e-mail ucznia' }),
      firstName: h('input', { placeholder: 'imię (nowe konto)' }),
      lastName: h('input', { placeholder: 'nazwisko (nowe konto)' }),
      password: h('input', { type: 'text', placeholder: 'hasło (nowe konto)' }),
    };
    addForm = h('form', { class: 'no-print', onsubmit: async (e) => {
      e.preventDefault();
      try {
        const r = await api(`/class/${classId}/students`, { method: 'POST', body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) });
        toast(r.created ? 'Utworzono konto i dodano ucznia' : 'Dodano ucznia do klasy'); refresh();
      } catch (ex) { toast(ex.message, 'err'); }
    } },
      h('h3', {}, 'Dodaj ucznia'),
      h('p', { class: 'muted' }, 'Jeśli uczeń ma już konto, wystarczy e-mail. Dla nowego ucznia uzupełnij też pozostałe pola.'),
      h('div', { class: 'row' }, Object.values(f)),
      h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Dodaj')));
  }
  return h('div', { class: 'card' },
    h('h2', {}, `Uczniowie (${data.students.length})`),
    data.students.length ? h('ul', { class: 'list' }, data.students.map((s) => h('li', {},
      avatar(s, 'sm'), h('a', { class: 'grow', href: `#/profile/${s.id}` }, `${s.lastName} ${s.firstName}`),
      data.canEdit && h('button', { class: 'danger small', onclick: async () => {
        if (!confirm(`Usunąć ${s.firstName} ${s.lastName} z klasy?`)) return;
        await api(`/class/${classId}/students/${s.id}`, { method: 'DELETE' }); refresh();
      } }, 'Usuń z klasy'))))
      : h('p', { class: 'muted' }, 'Brak uczniów w klasie.'),
    addForm);
}

function gradesCard(data, gradeData, refresh) {
  const classId = data.class.id;
  const rows = gradeData.students.map((s) => h('tr', {},
    gradeData.editable && h('td', {}, `${s.lastName} ${s.firstName}`),
    h('td', {}, s.grades.length ? s.grades.map((g) => h('span', { class: 'chip', title: `${g.subject}${g.description ? ' – ' + g.description : ''} (waga ${g.weight})` },
      `${g.subject}: ${g.value}`,
      gradeData.editable && h('button', { class: 'small danger', title: 'Usuń ocenę', onclick: async () => {
        await api(`/class/${classId}/grades/${g.id}`, { method: 'DELETE' }); refresh();
      } }, '×'))) : h('span', { class: 'muted' }, 'brak ocen')),
    h('td', {}, h('strong', {}, fmt(s.average)))));

  let addForm = null;
  if (gradeData.editable) {
    const f = {
      studentId: h('select', { required: true }, gradeData.students.map((s) => h('option', { value: s.id }, `${s.lastName} ${s.firstName}`))),
      subject: h('input', { required: true, maxlength: 60, placeholder: 'np. Matematyka' }),
      value: h('input', { type: 'number', required: true, min: 1, max: 6, step: 0.5, placeholder: '1–6' }),
      weight: h('input', { type: 'number', min: 1, max: 10, value: 1 }),
      description: h('input', { maxlength: 200, placeholder: 'opis (opcjonalnie)' }),
    };
    addForm = h('form', { class: 'no-print', onsubmit: async (e) => {
      e.preventDefault();
      try {
        await api(`/class/${classId}/grades`, { method: 'POST', body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) });
        toast('Dodano ocenę'); refresh();
      } catch (ex) { toast(ex.message, 'err'); }
    } },
      h('h3', {}, 'Dodaj ocenę'),
      h('div', { class: 'row' }, Object.values(f)),
      h('div', { class: 'actions' }, h('button', { type: 'submit' }, 'Dodaj ocenę')));
  }

  return h('div', { class: 'card' },
    h('h2', {}, gradeData.editable ? 'Oceny uczniów' : 'Moje oceny'),
    h('p', { class: 'muted' }, 'Oceny wpisują wychowawca lub administrator. Średnia jest ważona (waga oceny).'),
    h('div', { class: 'table-wrap' }, h('table', {},
      h('thead', {}, h('tr', {}, gradeData.editable && h('th', {}, 'Uczeń'), h('th', {}, 'Oceny'), h('th', {}, 'Średnia'))),
      h('tbody', {}, rows))),
    addForm);
}
