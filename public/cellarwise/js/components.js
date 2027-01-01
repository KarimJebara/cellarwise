// Small building blocks shared by several screens.
import { h, icon } from './ui.js';
import { dueBadge, dueSentence, formatAmount, urgency } from './model.js';

/** The big "days left" block. Colour and words both carry the state (never colour alone). */
export function badge(days, dueType = 1) {
  const { big, small } = dueBadge(days);
  const state = urgency(days, dueType);
  return h(
    'div',
    { class: `badge is-${state}`, role: 'img', 'aria-label': dueSentence(days) },
    h('span', { class: `badge__big${big.length > 3 ? ' is-word' : ''}` }, big),
    small ? h('span', { class: 'badge__small' }, small) : null,
  );
}

export function placeChip(place) {
  return h('span', { class: 'chip', 'data-tone': place.tone }, place.name);
}

export function amountText(lot) {
  const word = lot.amount === 1 ? lot.unit : lot.unitPlural || lot.unit;
  const base = `${formatAmount(lot.amount)}${word ? ` ${word.toLowerCase()}` : ''}`;
  return lot.opened > 0 ? `${base}, ${formatAmount(lot.opened)} opened` : base;
}

/** One tappable row for a product in a place. */
export function lotRow(lot, place, { onOpen, showPlace = true }) {
  return h(
    'button',
    { class: 'lot', type: 'button', onClick: () => onOpen(lot) },
    badge(lot.days, lot.dueType),
    h(
      'span',
      { class: 'lot__body' },
      h('span', { class: 'lot__name' }, lot.name),
      h('span', { class: 'lot__meta' }, showPlace && place ? placeChip(place) : null, h('span', null, amountText(lot))),
    ),
    icon('chevron', 20),
  );
}

export function emptyState(title, text, action) {
  return h(
    'div',
    { class: 'empty' },
    h('h3', { class: 'empty__title' }, title),
    h('p', { class: 'empty__text' }, text),
    action ?? null,
  );
}

export function pageHead(title, sub) {
  return h('header', { class: 'page__head' }, h('h1', null, title), sub ? h('p', { class: 'page__sub' }, sub) : null);
}

/**
 * A number stepper that updates in place (so keyboard focus is never lost) and also accepts typing.
 * Buttons use aria-disabled instead of disabled so focus stays on them at the limits.
 */
export function createStepper({ value, min = 1, max, labelledBy, onChange }) {
  let current = value;
  let limit = max;
  const input = h('input', {
    class: 'stepper__value',
    inputmode: 'decimal',
    autocomplete: 'off',
    'aria-label': 'Amount',
    value: formatAmount(current),
    onChange: () => {
      const typed = Number.parseFloat(String(input.value).replace(',', '.'));
      set(Number.isFinite(typed) ? typed : current, true);
    },
    onFocus: () => input.select(),
  });
  const step = (delta) => set(current + delta, true);
  const less = h('button', { class: 'stepper__btn', type: 'button', 'aria-label': 'One fewer', onClick: () => step(-1) }, icon('minus', 20));
  const more = h('button', { class: 'stepper__btn', type: 'button', 'aria-label': 'One more', onClick: () => step(1) }, icon('add', 20));
  const el = h('div', { class: 'stepper', role: 'group', 'aria-labelledby': labelledBy }, less, input, more);

  function sync() {
    input.value = formatAmount(current);
    less.setAttribute('aria-disabled', String(current <= min));
    more.setAttribute('aria-disabled', String(current >= limit));
  }

  function set(next, notify) {
    const clamped = Math.min(Math.max(next, min), limit);
    const changed = clamped !== current;
    current = clamped;
    sync();
    if (notify && changed) onChange(current);
  }

  sync();
  return {
    el,
    get value() {
      return current;
    },
    set: (n) => set(n, false),
    setMax: (m) => {
      limit = m;
      set(current, false);
    },
  };
}
