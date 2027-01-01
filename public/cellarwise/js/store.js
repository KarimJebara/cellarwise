// Builds the view model the screens use. A "lot" is one product in one place.
import { api } from './api.js';
import { daysUntil, placeTone } from './model.js';

/**
 * Turn raw stock entries into lots: one row per product per place, with the
 * soonest best-before date, total amount and how much of it is already opened.
 * Pure: takes plain data, returns new objects.
 */
export function buildLots({ places, products, units, entriesByPlace }, today = new Date()) {
  const productById = new Map(products.map((p) => [p.id, p]));
  const unitById = new Map(units.map((u) => [u.id, u]));
  const placeById = new Map(places.map((p) => [p.id, p]));
  const lots = new Map();

  for (const [placeId, entries] of entriesByPlace) {
    for (const entry of entries) {
      const product = productById.get(entry.product_id);
      if (!product || !placeById.has(placeId)) continue;
      const key = `${placeId}:${entry.product_id}`;
      const lot = lots.get(key) ?? {
        id: key,
        productId: product.id,
        name: product.name,
        placeId,
        unit: unitById.get(product.qu_id_stock)?.name ?? '',
        unitPlural: unitById.get(product.qu_id_stock)?.name_plural || unitById.get(product.qu_id_stock)?.name || '',
        dueType: product.due_type ?? 1,
        disableOpen: Boolean(product.disable_open),
        amount: 0,
        opened: 0,
        best_before_date: null,
        days: null,
        entries: [],
      };
      const amount = Number(entry.amount);
      const entryDays = daysUntil(entry.best_before_date, today);
      const isSooner = entryDays !== null && (lot.days === null || entryDays < lot.days);
      lots.set(key, {
        ...lot,
        amount: lot.amount + amount,
        opened: lot.opened + (entry.open ? amount : 0),
        best_before_date: isSooner ? entry.best_before_date : lot.best_before_date,
        days: isSooner ? entryDays : lot.days,
        entries: [...lot.entries, { stockId: entry.stock_id, amount, open: Boolean(entry.open), days: entryDays }],
      });
    }
  }
  return [...lots.values()];
}

/** Decorate places with a tone and counts derived from their lots. */
export function summarisePlaces(places, lots) {
  return places.map((place, index) => {
    const here = lots.filter((l) => l.placeId === place.id);
    return {
      ...place,
      tone: placeTone(place, index),
      lotCount: here.length,
      attention: here.filter((l) => l.days !== null && l.days <= 3).length,
    };
  });
}

export async function loadData() {
  const [allPlaces, products, units] = await Promise.all([api.places(), api.products(), api.units()]);
  const places = allPlaces.filter((p) => p.active !== 0);
  const results = await Promise.all(places.map((p) => api.entries(p.id)));
  const entriesByPlace = new Map(places.map((p, i) => [p.id, results[i]]));
  const lots = buildLots({ places, products, units, entriesByPlace });
  return { places: summarisePlaces(places, lots), products, units, lots };
}
