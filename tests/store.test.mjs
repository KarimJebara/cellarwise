import test from 'node:test';
import assert from 'node:assert/strict';
import { buildLots, summarisePlaces } from '../public/cellarwise/js/store.js';

const today = new Date(2027, 0, 1, 12);
const places = [
  { id: 2, name: 'Fridge', is_freezer: 0 },
  { id: 3, name: 'Freezer', is_freezer: 1 },
];
const products = [
  { id: 1, name: 'Milk', qu_id_stock: 9, due_type: 1 },
  { id: 2, name: 'Peas', qu_id_stock: 9, due_type: 1, disable_open: 1 },
];
const units = [{ id: 9, name: 'Piece', name_plural: 'Pieces' }];

test('buildLots merges entries per product per place and keeps the soonest date', () => {
  const entriesByPlace = new Map([
    [2, [
      { product_id: 1, amount: 2, best_before_date: '2027-01-10', stock_id: 'a', open: 0 },
      { product_id: 1, amount: 1, best_before_date: '2027-01-04', stock_id: 'b', open: 1 },
    ]],
    [3, [{ product_id: 2, amount: 4, best_before_date: '2999-12-31', stock_id: 'c', open: 0 }]],
  ]);
  const lots = buildLots({ places, products, units, entriesByPlace }, today);
  assert.equal(lots.length, 2);

  const milk = lots.find((l) => l.productId === 1);
  assert.equal(milk.amount, 3);
  assert.equal(milk.opened, 1);
  assert.equal(milk.best_before_date, '2027-01-04');
  assert.equal(milk.days, 3);
  assert.equal(milk.unit, 'Piece');
  assert.equal(milk.unitPlural, 'Pieces');
  assert.equal(milk.entries.length, 2);

  const peas = lots.find((l) => l.productId === 2);
  assert.equal(peas.days, null);
  assert.equal(peas.disableOpen, true);
});

test('buildLots ignores entries for unknown products or inactive places', () => {
  const entriesByPlace = new Map([
    [2, [{ product_id: 99, amount: 1, best_before_date: '2027-01-02', stock_id: 'x', open: 0 }]],
    [77, [{ product_id: 1, amount: 1, best_before_date: '2027-01-02', stock_id: 'y', open: 0 }]],
  ]);
  assert.deepEqual(buildLots({ places, products, units, entriesByPlace }, today), []);
});

test('summarisePlaces counts items and things needing attention without mutating input', () => {
  const lots = [
    { placeId: 2, days: 1 },
    { placeId: 2, days: 40 },
    { placeId: 3, days: null },
  ];
  const before = JSON.stringify(places);
  const result = summarisePlaces(places, lots);
  assert.equal(JSON.stringify(places), before);
  assert.deepEqual(
    result.map((p) => [p.name, p.tone, p.lotCount, p.attention]),
    [['Fridge', 'fridge', 2, 1], ['Freezer', 'freezer', 1, 0]],
  );
});
