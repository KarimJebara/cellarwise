// Tiny DOM helpers. Text is always added as text nodes (never innerHTML), so item
// names from the database can't inject markup.

export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'class') {
      el.className = value;
    } else if (key === 'style' && typeof value === 'object') {
      for (const [prop, v] of Object.entries(value)) el.style.setProperty(prop, v);
    } else if (value === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, String(value));
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function clear(el) {
  while (el.firstChild) el.removeChild(el.firstChild);
  return el;
}

// One consistent stroke icon set (24x24, 1.8 stroke, round caps). Static strings only.
const ICONS = {
  today: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  places: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/>',
  search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.2-4.2"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  minus: '<path d="M5 12h14"/>',
  move: '<path d="M4 12h14M13 6l6 6-6 6"/>',
  open: '<path d="M5 9h14l-1.5 10a2 2 0 0 1-2 1.7h-7a2 2 0 0 1-2-1.7L5 9Z"/><path d="M8 9V6.5A1.5 1.5 0 0 1 9.5 5H14l2 2"/>',
  camera: '<path d="M4 8a2 2 0 0 1 2-2h1.5l1-1.5h7L17.5 6H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z"/><circle cx="12" cy="12.5" r="3.5"/>',
  logo: '<path d="M5 19V9l7-5 7 5v10"/><path d="M5 13h14M5 16h14"/>',
};

export function icon(name, size = 22) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] ?? ''}</svg>`;
  return span;
}

let toastTimer = null;

/**
 * Show a short message with an optional action (for example "Undo").
 * Messages with an action stay longer, and stay while the pointer or keyboard focus is on them.
 */
export function toast(message, { label, onAction } = {}) {
  const region = document.getElementById('toasts');
  if (!region) return;
  clear(region);
  clearTimeout(toastTimer);
  const close = () => clear(region);
  const ms = label && onAction ? 20_000 : 6_000;
  const arm = () => {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(close, ms);
  };
  const hold = () => clearTimeout(toastTimer);
  const el = h(
    'div',
    { class: 'toast', onPointerenter: hold, onPointerleave: arm, onFocusin: hold, onFocusout: arm },
    h('span', { class: 'toast__text' }, message),
    label && onAction
      ? h(
          'button',
          {
            class: 'toast__action',
            type: 'button',
            onClick: async () => {
              close();
              await onAction();
            },
          },
          label,
        )
      : null,
  );
  region.append(el);
  arm();
}
