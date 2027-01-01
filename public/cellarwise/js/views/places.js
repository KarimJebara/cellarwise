import { h, icon, clear } from '../ui.js';
import { emptyState, lotRow, pageHead } from '../components.js';
import { sortByDue } from '../model.js';
import { openSheet } from './sheet.js';

/** `placeId` comes from the route (#/places/3). With a search term we look everywhere. */
export function renderPlaces(root, ctx, placeId) {
  const { data } = ctx;
  const placeById = new Map(data.places.map((p) => [p.id, p]));
  const selected = placeById.get(placeId) ?? data.places[0];
  let query = '';

  const tabs = h(
    'nav',
    { class: 'place-tabs', 'aria-label': 'Places' },
    data.places.map((place) =>
      h(
        'a',
        {
          class: 'place-tab',
          href: `#/places/${place.id}`,
          'data-tone': place.tone,
          'aria-current': place.id === selected?.id && !query ? 'page' : null,
        },
        h('span', { class: 'place-tab__name' }, place.name),
        h('span', { class: 'place-tab__count' }, String(place.lotCount)),
      ),
    ),
  );

  const list = h('div', { class: 'lot-list-wrap' });

  const search = h('input', {
    class: 'search__input',
    type: 'search',
    placeholder: 'Find anything, in any place',
    'aria-label': 'Find anything, in any place',
    autocomplete: 'off',
    onInput: (e) => {
      query = e.target.value.trim().toLowerCase();
      drawList();
      tabs.querySelectorAll('.place-tab').forEach((tab) => {
        if (query) tab.removeAttribute('aria-current');
        else if (tab.getAttribute('href') === `#/places/${selected?.id}`) tab.setAttribute('aria-current', 'page');
      });
    },
  });

  function drawList() {
    clear(list);
    const pool = query ? data.lots.filter((l) => l.name.toLowerCase().includes(query)) : data.lots.filter((l) => l.placeId === selected?.id);
    const rows = sortByDue(pool);
    if (rows.length === 0) {
      list.append(
        query
          ? emptyState('No match', `Nothing called “${search.value.trim()}” is in stock.`, h('a', { class: 'btn', href: '#/add' }, icon('add', 20), 'Add it'))
          : emptyState(`${selected?.name ?? 'This place'} is empty`, 'Add what you put in here and it will show up with its dates.', h('a', { class: 'btn btn--primary', href: '#/add' }, icon('scan', 20), 'Add something')),
      );
      return;
    }
    list.append(h('div', { class: 'lot-list' }, rows.map((lot) => lotRow(lot, placeById.get(lot.placeId), { onOpen: (l) => openSheet(l, ctx), showPlace: Boolean(query) }))));
  }

  drawList();
  root.append(
    pageHead('Places', 'Everything you have, by where it is kept.'),
    h('div', { class: 'places' }, h('div', { class: 'search' }, icon('search', 20), search), tabs, list),
  );
}
