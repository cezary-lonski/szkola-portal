import { api } from './api.js';
import { h, mount, avatar } from './util.js';
import { loginView } from './views/login.js';
import { homeView } from './views/home.js';
import { announcementsView } from './views/announcements.js';
import { projectsView } from './views/projects.js';
import { classView } from './views/klasa.js';
import { quizGenView, testGenView } from './views/generators.js';
import { quizView } from './views/quiz.js';
import { profileView } from './views/profile.js';
import { adminView } from './views/admin.js';

const root = document.getElementById('app');
const ctx = { user: null };
const TEACHER = ['admin', 'teacher', 'homeroom'];

// Zakładki widoczne dla danej rangi
function tabsFor(user) {
  const tabs = [
    { path: 'home', label: 'Start' },
    { path: 'announcements', label: 'Ogłoszenia' },
    { path: 'projects', label: 'Projekt szkolny' },
  ];
  if (user.role === 'admin' || user.role === 'homeroom' || user.role === 'student') tabs.push({ path: 'class', label: 'Klasa' });
  tabs.push({ path: 'quiz-gen', label: 'Generator quizów' });
  if (TEACHER.includes(user.role)) tabs.push({ path: 'test-gen', label: 'Sprawdziany i kartkówki' });
  if (user.role === 'admin') tabs.push({ path: 'admin', label: 'Panel administratora' });
  return tabs;
}

const routes = {
  home: homeView,
  announcements: announcementsView,
  projects: projectsView,
  class: classView,
  'quiz-gen': quizGenView,
  'test-gen': testGenView,
  quiz: quizView,
  profile: profileView,
  admin: adminView,
};

function credits() {
  return h('footer', { class: 'credits' },
    'Stworzone przez ',
    h('a', { href: 'https://kurczak.lonski.pl', target: '_blank', rel: 'noopener' }, 'Cezary Łoński'), ', ',
    h('a', { href: 'https://gry.owczarek248.workers.dev', target: '_blank', rel: 'noopener' }, 'Czarek Zientek'), ' i ',
    h('strong', {}, 'Mateusz Just'));
}

function parseHash() {
  const [path = 'home', ...params] = (location.hash.replace(/^#\/?/, '') || 'home').split('/');
  return { path, params };
}

async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  ctx.user = null;
  location.hash = '';
  render();
}

async function render() {
  if (!ctx.user) {
    mount(root, h('main', {}, loginView(ctx, async (user) => { ctx.user = user; location.hash = '#/home'; render(); })), credits());
    return;
  }
  const { path, params } = parseHash();
  const tabs = tabsFor(ctx.user);
  const view = routes[path] || homeView;

  const header = h('header', { class: 'top' }, h('div', { class: 'top-inner' },
    h('a', { class: 'brand', href: '#/home' }, '🎓 Portal szkoły'),
    h('nav', { class: 'tabs' }, tabs.map((t) =>
      h('a', { href: `#/${t.path}`, class: t.path === path ? 'active' : '' }, t.label))),
    h('a', { class: 'user-chip', href: `#/profile/${ctx.user.id}`, title: 'Mój profil' },
      avatar(ctx.user, 'sm'), `${ctx.user.firstName}`),
    h('button', { class: 'secondary small', onclick: logout }, 'Wyloguj')));

  const main = h('main', {}, h('p', { class: 'muted' }, 'Ładowanie…'));
  mount(root, header, main, credits());
  try {
    const node = await view({ ...ctx, params, refresh: render });
    // jeśli użytkownik zdążył przejść gdzie indziej, nie nadpisuj nowego widoku
    if (parseHash().path === path) main.replaceChildren(node);
  } catch (e) {
    if (e.status === 401) { ctx.user = null; return render(); }
    main.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'Ups…'), h('p', { class: 'error' }, e.message)));
  }
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', render);

(async () => {
  try { ctx.user = (await api('/auth/me')).user; } catch { ctx.user = null; }
  render();
})();
