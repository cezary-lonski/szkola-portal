import { api } from '../api.js';
import { h, mount, toast } from '../util.js';

export async function quizView({ params, user }) {
  const { quiz } = await api(`/quizzes/${params[0]}`);
  const box = h('div', { class: 'card' });
  let i = 0; let score = 0;

  function question() {
    const q = quiz.questions[i];
    const bar = h('div', { class: 'progress' }, h('div', {}));
    bar.firstChild.style.width = `${(i / quiz.questions.length) * 100}%`;
    const feedback = h('div', {});
    let answered = false;
    const buttons = q.options.map((o, idx) => h('button', { class: 'option', onclick: () => {
      if (answered) return; answered = true;
      buttons.forEach((b, k) => { if (k === q.correct) b.classList.add('correct'); });
      if (idx === q.correct) score++; else buttons[idx].classList.add('wrong');
      feedback.append(
        q.explanation && h('p', { class: 'notice' }, q.explanation),
        h('button', { onclick: () => { i++; i < quiz.questions.length ? question() : finish(); } }, i + 1 < quiz.questions.length ? 'Następne pytanie →' : 'Zobacz wynik'));
    } }, o));
    mount(box, bar, h('p', { class: 'muted' }, `Pytanie ${i + 1} z ${quiz.questions.length}`), h('h2', {}, q.question), buttons, feedback);
  }

  function finish() {
    const pct = Math.round((score / quiz.questions.length) * 100);
    mount(box, h('h2', {}, `Wynik: ${score} / ${quiz.questions.length} (${pct}%)`),
      h('p', {}, pct >= 80 ? '🎉 Świetnie!' : pct >= 50 ? '👍 Nieźle, ćwicz dalej!' : '📚 Warto jeszcze powtórzyć materiał.'),
      h('div', { class: 'actions' }, h('button', { onclick: () => { i = 0; score = 0; question(); } }, 'Spróbuj ponownie'),
        h('a', { class: 'btn secondary', href: `#/profile/${quiz.ownerId}` }, 'Wróć do profilu autora')));
  }
  question();

  const manage = quiz.canManage && h('div', { class: 'card no-print' },
    h('strong', {}, 'Zarządzanie quizem: '),
    h('button', { class: 'secondary small', onclick: async () => {
      await api(`/quizzes/${quiz.id}`, { method: 'PATCH', body: { isPrivate: !quiz.isPrivate } });
      toast(quiz.isPrivate ? 'Quiz jest teraz publiczny' : 'Quiz jest teraz prywatny'); location.reload();
    } }, quiz.isPrivate ? 'Zrób publicznym' : 'Zrób prywatnym'), ' ',
    h('button', { class: 'danger small', onclick: async () => {
      if (!confirm('Usunąć ten quiz?')) return;
      await api(`/quizzes/${quiz.id}`, { method: 'DELETE' }); location.hash = `#/profile/${user.id}`;
    } }, 'Usuń'));

  return h('div', {},
    h('h1', {}, quiz.title),
    h('p', { class: 'muted' }, 'Autor: ', h('a', { href: `#/profile/${quiz.ownerId}` }, quiz.ownerName), ' ',
      quiz.isPrivate && h('span', { class: 'badge private' }, '🔒 prywatny')),
    box, manage);
}
