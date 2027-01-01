// The bottom sheet (phone) / side panel (laptop) for one product in one place.
// Built once and updated in place, so keyboard focus is never lost while changing the count.
import { api, transactionOf } from '../api.js';
import { badge, placeChip, amountText, createStepper } from '../components.js';
import { dueSentence, formatDay, formatAmount } from '../model.js';
import { h, icon, clear, toast } from '../ui.js';

const dialog = () => document.getElementById('sheet');

export function closeSheet() {
  const el = dialog();
  if (el?.open) el.close();
}

/** ctx: { data, refresh({quiet}), go(hash), focusMain() } */
export function openSheet(lot, ctx) {
  const el = dialog();
  const place = ctx.data.places.find((p) => p.id === lot.placeId);
  const others = ctx.data.places.filter((p) => p.id !== lot.placeId);
  const hashAtOpen = location.hash;
  const unopened = Math.max(0, lot.amount - lot.opened);
  // Whole steps, but a remainder below 1 (or the last 0.5 of 2.5) stays reachable through "All".
  const max = lot.amount >= 1 ? Math.floor(lot.amount) : lot.amount;
  let busy = false;

  const fmt = formatAmount;
  const stepper = createStepper({ value: Math.min(1, max), min: Math.min(1, max), max, labelledBy: 'howmany-sheet', onChange: () => sync() });
  const count = () => stepper.value;

  const errorEl = h('p', { class: 'form-error', role: 'alert', hidden: true });
  const action = (iconName, cls, onClick) => {
    const label = h('span');
    const button = h('button', { class: cls, type: 'button', onClick }, icon(iconName, 20), label);
    return { button, setLabel: (text) => { label.textContent = text; } };
  };

  const use = action('check', 'btn btn--primary btn--big', () => act(() => api.consume(lot.productId, count(), { placeId: lot.placeId }), `Used ${fmt(count())} ${lot.name}`));
  const opened = action('open', 'btn', () => act(() => api.open(lot.productId, Math.min(count(), unopened), lot.placeId), `Marked ${lot.name} as opened`));
  const thrown = action('minus', 'btn', () => act(() => api.consume(lot.productId, count(), { placeId: lot.placeId, spoiled: true }), `Threw away ${fmt(count())} ${lot.name}`));
  const allBtn = h('button', { class: 'link-btn link-btn--inline', type: 'button', onClick: () => { stepper.set(lot.amount); sync(); } }, '');
  const moveLabel = h('span', { class: 'field__label' });
  const moveChips = others.map((p) =>
    h('button', { class: 'pick', type: 'button', 'data-tone': p.tone, onClick: () => act(() => api.transfer(lot.productId, count(), lot.placeId, p.id), `Moved ${fmt(count())} ${lot.name} to ${p.name}`) }, icon('move', 18), p.name),
  );
  const allButtons = [use.button, opened.button, thrown.button, ...moveChips];

  function sync() {
    const n = count();
    use.setLabel(`Use ${fmt(n)}`);
    opened.setLabel(`Mark ${fmt(Math.min(n, unopened))} opened`);
    thrown.setLabel(`Throw away ${fmt(n)}`);
    moveLabel.textContent = `Move ${fmt(n)} to`;
    allBtn.textContent = `Use all ${fmt(lot.amount)}`;
    allBtn.hidden = lot.amount === 1 || n === lot.amount;
    opened.button.hidden = unopened < 1 || lot.disableOpen;
  }

  function setBusy(value) {
    busy = value;
    for (const b of allButtons) b.disabled = value;
  }

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }

  async function act(run, message) {
    if (busy) return;
    setBusy(true);
    showError('');
    let result;
    try {
      result = await run();
    } catch (err) {
      setBusy(false);
      showError(err.message);
      return;
    }
    // The stock change is saved. A failed refresh must not be reported as a failed action.
    const transactionId = transactionOf(result);
    let refreshed = true;
    try {
      await ctx.refresh();
    } catch {
      refreshed = false;
    }
    closeSheet();
    ctx.focusMain?.();
    toast(refreshed ? message : `${message}. Saved, but the list couldn’t refresh.`, transactionId ? { label: 'Undo', onAction: () => undo(transactionId) } : {});
  }

  async function undo(transactionId) {
    try {
      await api.undo(transactionId);
      await ctx.refresh({ quiet: location.hash !== hashAtOpen });
      toast('Undone');
    } catch (err) {
      toast(err.message);
    }
  }

  const moreItems = [opened.button, thrown.button];
  const more = h(
    'details',
    { class: 'more' },
    h('summary', { class: 'more__summary' }, 'More'),
    h('div', { class: 'more__body' }, moreItems, others.length ? h('div', { class: 'field' }, moveLabel, h('div', { class: 'chips' }, moveChips)) : null),
  );

  el.setAttribute('aria-label', lot.name);
  clear(el).append(
    h(
      'div',
      { class: 'sheet__inner' },
      h(
        'header',
        { class: 'sheet__head' },
        h('div', null, h('h2', { class: 'sheet__title' }, lot.name), h('p', { class: 'sheet__meta' }, place ? placeChip(place) : null, h('span', null, amountText(lot)))),
        h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Close', onClick: closeSheet }, icon('close')),
      ),
      h(
        'div',
        { class: 'sheet__due' },
        badge(lot.days, lot.dueType),
        h('div', null, h('p', { class: 'sheet__due-line' }, dueSentence(lot.days)), lot.best_before_date ? h('p', { class: 'sheet__due-date' }, formatDay(lot.best_before_date)) : null),
      ),
      errorEl,
      h('div', { class: 'field' }, h('span', { class: 'field__label', id: 'howmany-sheet' }, 'How many?'), h('div', { class: 'stepper-row' }, stepper.el, allBtn)),
      use.button,
      more,
      h('button', { class: 'link-btn', type: 'button', onClick: () => { closeSheet(); ctx.go(`#/add/${lot.productId}`); } }, 'Add more of this'),
    ),
  );
  sync();
  if (!el.open) el.showModal();
}
