import { api } from '../api.js';
import { h, mount } from '../util.js';

// Logowanie w krokach: e-mail -> hasło (jest konto) albo rejestracja (nie ma konta)
export function loginView(_ctx, onLogin) {
  const box = h('div', { class: 'auth-wrap' });
  let email = '';

  function title() {
    return [h('h1', {}, '🎓 Portal szkoły'), h('p', { class: 'muted' }, 'Zaloguj się kontem szkolnym.')];
  }

  function stepEmail(message) {
    const input = h('input', { type: 'email', required: true, autocomplete: 'username', placeholder: 'np. imie.nazwisko@szkola.pl', value: email });
    const err = h('p', { class: 'error' }, message || '');
    const form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      email = input.value.trim();
      err.textContent = '';
      try {
        const { status } = await api('/auth/check', { method: 'POST', body: { email } });
        if (status === 'active') stepPassword();
        else if (status === 'pending') stepWaiting('Twoje konto czeka na akceptację administratora. Wyślemy e-mail, gdy zostaniesz zaakceptowany.');
        else if (status === 'rejected') stepWaiting('Prośba o konto dla tego adresu została odrzucona. Skontaktuj się z administratorem.');
        else stepRegister('Nie ma jeszcze konta dla tego adresu. Wypełnij formularz – poprosimy administratora o akceptację.');
      } catch (ex) { err.textContent = ex.message; }
    } },
      h('label', {}, 'Adres e-mail'), input,
      h('div', { class: 'actions' },
        h('button', { type: 'submit' }, 'Dalej'),
        h('button', { type: 'button', class: 'secondary', onclick: () => { email = input.value.trim(); stepRegister(); } }, 'Nie mam konta')),
      err);
    mount(box, title(), form);
    input.focus();
  }

  function stepPassword() {
    const pass = h('input', { type: 'password', required: true, autocomplete: 'current-password' });
    const err = h('p', { class: 'error' });
    const form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      try {
        const { user } = await api('/auth/login', { method: 'POST', body: { email, password: pass.value } });
        onLogin(user);
      } catch (ex) {
        if (ex.code === 'pending') stepWaiting(ex.message);
        else err.textContent = ex.message;
      }
    } },
      h('p', {}, 'Konto: ', h('strong', {}, email)),
      h('label', {}, 'Hasło'), pass,
      h('div', { class: 'actions' },
        h('button', { type: 'submit' }, 'Zaloguj się'),
        h('button', { type: 'button', class: 'secondary', onclick: () => stepEmail() }, 'Zmień e-mail')),
      err);
    mount(box, title(), form);
    pass.focus();
  }

  function stepRegister(info) {
    const f = {
      firstName: h('input', { required: true, maxlength: 60, autocomplete: 'given-name' }),
      lastName: h('input', { required: true, maxlength: 60, autocomplete: 'family-name' }),
      className: h('input', { required: true, maxlength: 20, placeholder: 'np. 3A (nauczyciel: wpisz „-”)' }),
      email: h('input', { type: 'email', required: true, value: email }),
      password: h('input', { type: 'password', required: true, minlength: 8, autocomplete: 'new-password' }),
    };
    const err = h('p', { class: 'error' });
    const form = h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      err.textContent = '';
      try {
        await api('/auth/register', { method: 'POST', body: Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value])) });
        email = f.email.value.trim();
        stepWaiting('Wniosek wysłany! Oczekiwanie na akceptację – wyślemy e-mail, gdy zostaniesz zaakceptowany.', true);
      } catch (ex) { err.textContent = ex.message; }
    } },
      info && h('div', { class: 'notice' }, info),
      h('div', { class: 'row' }, h('div', {}, h('label', {}, 'Imię'), f.firstName), h('div', {}, h('label', {}, 'Nazwisko'), f.lastName)),
      h('label', {}, 'Klasa'), f.className,
      h('label', {}, 'Adres e-mail (na ten adres wyślemy wiadomość)'), f.email,
      h('label', {}, 'Hasło (min. 8 znaków)'), f.password,
      h('div', { class: 'actions' },
        h('button', { type: 'submit' }, 'Poproś o konto'),
        h('button', { type: 'button', class: 'secondary', onclick: () => stepEmail() }, 'Wróć')),
      err);
    mount(box, title(), form);
    f.firstName.focus();
  }

  function stepWaiting(text, success) {
    mount(box, title(), h('div', { class: 'card' },
      h('div', { class: success ? 'notice' : 'notice warn' }, h('strong', {}, '⏳ Oczekiwanie na akceptację'), h('p', {}, text)),
      h('div', { class: 'actions' }, h('button', { class: 'secondary', onclick: () => stepEmail() }, 'Wróć do logowania'))));
  }

  stepEmail();
  return box;
}
