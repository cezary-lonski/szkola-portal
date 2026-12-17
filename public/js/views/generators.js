import { api } from '../api.js';
import { h, toast } from '../util.js';

const DIFFICULTIES = ['łatwy', 'średni', 'trudny'];
const diffSelect = () => h('select', {}, DIFFICULTIES.map((d) => h('option', { value: d, selected: d === 'średni' }, d)));

function aiNote() {
  return h('p', { class: 'muted' }, 'Wklej fragment lekcji, notatki lub tekst z podręcznika. AI przygotuje pytania na jego podstawie.');
}

// ---------- Generator quizów (każdy zalogowany) ----------
export function quizGenView({ user }) {
  const f = {
    title: h('input', { maxlength: 120, placeholder: 'Pusty = tytuł wymyśli AI' }),
    text: h('textarea', { required: true, minlength: 50, maxlength: 12000, placeholder: 'Wklej tekst do nauki…' }),
    count: h('input', { type: 'number', min: 3, max: 20, value: 8 }),
    difficulty: diffSelect(),
    isPrivate: h('input', { type: 'checkbox' }),
  };
  const btn = h('button', { type: 'submit' }, '✨ Generuj quiz');
  const err = h('p', { class: 'error' });
  const form = h('form', { class: 'card', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = '';
    btn.disabled = true; btn.textContent = 'Generuję… (to może potrwać kilkanaście sekund)';
    try {
      const { id } = await api('/generators/quiz', { method: 'POST', body: {
        title: f.title.value, text: f.text.value, count: f.count.value, difficulty: f.difficulty.value, isPrivate: f.isPrivate.checked } });
      location.hash = `#/quiz/${id}`;
    } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = '✨ Generuj quiz'; }
  } },
    aiNote(),
    h('label', {}, 'Tytuł (opcjonalnie)'), f.title,
    h('label', {}, 'Materiał'), f.text,
    h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Liczba pytań'), f.count), h('div', {}, h('label', {}, 'Poziom'), f.difficulty)),
    h('label', { class: 'inline-check' }, f.isPrivate, 'Quiz prywatny (widoczny tylko dla mnie)'),
    h('div', { class: 'actions' }, btn), err);
  return h('div', {}, h('h1', {}, '🧠 Generator quizów'),
    h('p', {}, 'Gotowy quiz pojawi się na Twoim profilu. Domyślnie widzą go wszyscy, chyba że zaznaczysz „prywatny”.'), form);
}

// ---------- Generator sprawdzianów i kartkówek (nauczyciele) ----------
export function testGenView() {
  const f = {
    title: h('input', { maxlength: 120, placeholder: 'np. Sprawdzian – Średniowiecze' }),
    kind: h('select', {}, h('option', { value: 'kartkowka' }, 'Kartkówka'), h('option', { value: 'sprawdzian' }, 'Sprawdzian')),
    text: h('textarea', { required: true, minlength: 50, maxlength: 12000, placeholder: 'Wklej materiał, z którego ma być praca…' }),
    count: h('input', { type: 'number', min: 3, max: 30, placeholder: 'domyślnie 5 / 12' }),
    groups: h('select', {}, h('option', { value: 1 }, '1 grupa'), h('option', { value: 2 }, '2 grupy (A i B)')),
    difficulty: diffSelect(),
  };
  const result = h('div', {});
  const btn = h('button', { type: 'submit' }, '✨ Generuj');
  const err = h('p', { class: 'error' });
  const form = h('form', { class: 'card no-print', onsubmit: async (e) => {
    e.preventDefault();
    err.textContent = ''; result.replaceChildren();
    btn.disabled = true; btn.textContent = 'Generuję…';
    try {
      const { test } = await api('/generators/test', { method: 'POST', body: {
        title: f.title.value, kind: f.kind.value, text: f.text.value, count: f.count.value, groups: f.groups.value, difficulty: f.difficulty.value } });
      result.replaceChildren(sheet(test));
    } catch (ex) { err.textContent = ex.message; }
    btn.disabled = false; btn.textContent = '✨ Generuj';
  } },
    aiNote(),
    h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Rodzaj'), f.kind), h('div', {}, h('label', {}, 'Grupy'), f.groups),
      h('div', {}, h('label', {}, 'Liczba zadań'), f.count), h('div', {}, h('label', {}, 'Poziom'), f.difficulty)),
    h('label', {}, 'Tytuł (opcjonalnie)'), f.title,
    h('label', {}, 'Materiał'), f.text,
    h('div', { class: 'actions' }, btn), err);

  return h('div', {}, h('h1', { class: 'no-print' }, '📝 Sprawdziany i kartkówki'), form, result);
}

function sheet(test) {
  const keyBox = h('input', { type: 'checkbox' });
  const wrap = h('div', {},
    h('div', { class: 'actions no-print' },
      h('button', { onclick: () => window.print() }, '🖨️ Drukuj'),
      h('label', { class: 'inline-check' }, keyBox, 'Pokaż klucz odpowiedzi')),
    ...test.groups.map((g, gi) => h('div', { class: `card sheet${gi ? ' page-break' : ''}` },
      h('h2', {}, `${test.title}${test.groups.length > 1 ? ` – grupa ${g.name}` : ''}`),
      h('p', {}, 'Imię i nazwisko: ……………………………………  Klasa: ………  Data: …………………'),
      h('ol', {}, g.questions.map((q) => h('li', {},
        h('strong', {}, q.question), q.points > 1 && h('span', { class: 'muted' }, ` (${q.points} pkt)`),
        q.type === 'closed' && q.options.length
          ? h('ul', { class: 'options-list' }, q.options.map((o, i) => h('li', {}, `${'abcdef'[i]}) ${o}`)))
          : h('div', {}, h('div', { class: 'line' }), h('div', { class: 'line' })),
        h('div', { class: 'answer-key hide-in-print answer' }, `Odpowiedź: ${q.answer}`)))))));
  // klucz odpowiedzi domyślnie ukryty
  const toggle = () => wrap.querySelectorAll('.answer').forEach((el) => el.classList.toggle('hidden', !keyBox.checked));
  keyBox.addEventListener('change', toggle); toggle();
  return wrap;
}
