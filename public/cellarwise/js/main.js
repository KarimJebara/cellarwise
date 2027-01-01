import { ApiError, api } from './api.js';
import { loadData } from './store.js';
import { h, icon, clear } from './ui.js';
import { closeSheet } from './views/sheet.js';
import { renderToday } from './views/today.js';
import { renderPlaces } from './views/places.js';
import { renderAdd } from './views/add.js';
import { renderLogin } from './views/login.js';

const app = document.getElementById('app');
const TITLES = { today: 'Today', places: 'Places', add: 'Add' };

let refreshSeq = 0;

const ctx = {
  data: null,
  go: (hash) => {
    location.hash = hash;
  },
  focusMain: () => shell?.main.focus({ preventScroll: true }),
  /**
   * Reload stock. `quiet` updates the data but leaves the current screen as it is.
   * If two reloads overlap, only the newest one is applied.
   */
  refresh: async ({ quiet = false } = {}) => {
    const mine = ++refreshSeq;
    const data = await loadData();
    if (mine !== refreshSeq) return;
    ctx.data = data;
    if (!quiet) drawRoute();
  },
};

let shell = null;
let cleanup = null;

function parseRoute() {
  const [name = 'today', arg] = location.hash.replace(/^#\/?/, '').split('/');
  const id = Number.parseInt(arg, 10);
  return { name: TITLES[name] ? name : 'today', id: Number.isFinite(id) ? id : undefined };
}

function buildShell() {
  const link = (href, name, label, iconName) =>
    h('a', { class: `nav__item nav__item--${name}`, href, 'data-route': name }, icon(iconName, 24), h('span', { class: 'nav__label' }, label));

  const main = h('main', { class: 'main', id: 'main', tabindex: '-1' });
  const nav = h(
    'nav',
    { class: 'nav', 'aria-label': 'Main' },
    h('div', { class: 'nav__brand' }, h('span', { class: 'nav__logo' }, icon('logo', 22)), h('span', { class: 'nav__name' }, 'Cellarwise')),
    link('#/today', 'today', 'Today', 'today'),
    link('#/add', 'add', 'Add', 'add'),
    link('#/places', 'places', 'Places', 'places'),
    h('button', { class: 'nav__signout', type: 'button', onClick: signOut }, 'Sign out'),
  );
  clear(app).append(h('div', { class: 'app' }, nav, main));
  return { nav, main };
}

async function signOut() {
  try {
    await fetch('/logout', { credentials: 'same-origin' });
  } finally {
    location.reload();
  }
}

function drawRoute() {
  if (!shell || !ctx.data) return;
  closeSheet();
  cleanup?.();
  cleanup = null;

  const { name, id } = parseRoute();
  shell.nav.querySelectorAll('[data-route]').forEach((a) => {
    if (a.dataset.route === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  document.title = `${TITLES[name]} · Cellarwise`;

  const main = clear(shell.main);
  if (name === 'places') renderPlaces(main, ctx, id);
  else if (name === 'add') cleanup = renderAdd(main, ctx, id) ?? null;
  else renderToday(main, ctx);
}

function showError(err) {
  clear(app).append(
    h(
      'main',
      { class: 'login' },
      h(
        'div',
        { class: 'login__card' },
        h('h1', { class: 'login__title' }, 'Can’t load your stock'),
        h('p', { class: 'form-error', role: 'alert' }, err.message),
        h('button', { class: 'btn btn--primary btn--block', type: 'button', onClick: start }, 'Try again'),
      ),
    ),
  );
}

async function start() {
  try {
    await api.session();
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return renderLogin(app, { onSignedIn: start });
    return showError(err);
  }
  try {
    ctx.data = await loadData();
  } catch (err) {
    return showError(err);
  }
  shell = buildShell();
  drawRoute();
  shell.main.focus({ preventScroll: true });
}

// The session ran out while the app was open: show the sign-in screen instead of a dead end.
window.addEventListener('cellarwise:signed-out', () => {
  if (!shell) return;
  shell = null;
  cleanup?.();
  cleanup = null;
  closeSheet();
  renderLogin(app, { onSignedIn: start });
});

window.addEventListener('hashchange', () => {
  drawRoute();
  shell?.main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

// Close the sheet when tapping the dim backdrop.
document.getElementById('sheet')?.addEventListener('click', (event) => {
  if (event.target === event.currentTarget) closeSheet();
});

start();
