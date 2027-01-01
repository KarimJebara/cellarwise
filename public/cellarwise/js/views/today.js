import { h, icon } from '../ui.js';
import { emptyState, lotRow, pageHead } from '../components.js';
import { sortByDue } from '../model.js';
import { openSheet } from './sheet.js';

const WINDOW_DAYS = 7;

export function renderToday(root, ctx) {
  const { data } = ctx;
  const placeById = new Map(data.places.map((p) => [p.id, p]));
  const soon = sortByDue(data.lots.filter((l) => l.days !== null && l.days <= WINDOW_DAYS));

  const dateText = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const summary =
    data.lots.length === 0
      ? 'Nothing is catalogued yet.'
      : soon.length === 0
        ? 'Nothing needs using up this week.'
        : `${soon.length} ${soon.length === 1 ? 'thing needs' : 'things need'} using up this week.`;

  root.append(
    pageHead('Today', `${dateText}. ${summary}`),
    h(
      'div',
      { class: 'today' },
      h(
        'section',
        { class: 'section', 'aria-labelledby': 'eat-first' },
        h('h2', { class: 'section__title', id: 'eat-first' }, 'Use these first'),
        soon.length
          ? h('div', { class: 'lot-list' }, soon.map((lot) => lotRow(lot, placeById.get(lot.placeId), { onOpen: (l) => openSheet(l, ctx) })))
          : emptyState(
              data.lots.length ? 'All clear' : 'Start your first shelf',
              data.lots.length ? 'Everything you have keeps for more than a week.' : 'Scan a barcode or type a name to add what is in the fridge, freezer or cellar.',
              data.lots.length ? null : h('a', { class: 'btn btn--primary', href: '#/add' }, icon('scan', 20), 'Add something'),
            ),
      ),
      h(
        'section',
        { class: 'section', 'aria-labelledby': 'places' },
        h('h2', { class: 'section__title', id: 'places' }, 'Where things are'),
        h(
          'div',
          { class: 'place-grid' },
          data.places.map((place) =>
            h(
              'a',
              { class: 'place', href: `#/places/${place.id}`, 'data-tone': place.tone },
              h('span', { class: 'place__name' }, place.name),
              h(
                'span',
                { class: 'place__line' },
                h('span', { class: 'place__count' }, `${place.lotCount} ${place.lotCount === 1 ? 'item' : 'items'}`),
                h('span', { class: 'place__note' }, place.attention > 0 ? `${place.attention} soon` : place.lotCount ? 'All fine' : 'Empty'),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
