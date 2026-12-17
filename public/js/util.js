// Mały helper do budowania HTML bez innerHTML (dzięki temu treści użytkowników nie wstrzykną kodu).
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value') node.value = v;
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, v);
  }
  append(node, children);
  return node;
}

function append(node, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);

export function mount(root, ...children) {
  root.replaceChildren();
  append(root, children);
}

export function formatDate(s) {
  if (!s) return '';
  const d = new Date(s.includes('T') ? s : s.replace(' ', 'T') + 'Z');
  return isNaN(d) ? s : d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function initials(u) {
  return ((u.firstName || '?')[0] + (u.lastName || '')[0]).toUpperCase();
}

// Awatar: zdjęcie albo kółko z inicjałami
export function avatar(u, size = 'md') {
  if (u.avatar) return h('img', { class: `avatar ${size}`, src: u.avatar, alt: `${u.firstName} ${u.lastName}` });
  return h('div', { class: `avatar ${size} placeholder`, 'aria-hidden': 'true' }, initials(u));
}

export function toast(msg, type = 'ok') {
  const t = h('div', { class: `toast ${type}`, role: 'status' }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 3500);
}

export const CATEGORY_LABELS = { ogolne: 'Ogólne', konkurs: 'Konkurs', kolko: 'Kółko', wydarzenie: 'Wydarzenie' };
