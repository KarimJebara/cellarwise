import test from 'node:test';
import assert from 'node:assert/strict';
import {
  NEVER,
  parseDay,
  daysUntil,
  urgency,
  dueBadge,
  dueSentence,
  formatAmount,
  sortByDue,
  placeTone,
  isoDay,
  inDays,
} from '../public/cellarwise/js/model.js';

const today = new Date(2027, 0, 1, 15, 30); // 1 Jan 2027, mid-afternoon

test('parseDay returns null for empty, never and garbage', () => {
  assert.equal(parseDay(''), null);
  assert.equal(parseDay(null), null);
  assert.equal(parseDay(NEVER), null);
  assert.equal(parseDay('not-a-date'), null);
  assert.equal(parseDay('2027-01-03').getDate(), 3);
});

test('daysUntil counts calendar days regardless of time of day', () => {
  assert.equal(daysUntil('2027-01-01', today), 0);
  assert.equal(daysUntil('2027-01-03', today), 2);
  assert.equal(daysUntil('2026-12-31', today), -1);
  assert.equal(daysUntil(NEVER, today), null);
});

test('daysUntil is stable across a DST change', () => {
  const beforeDst = new Date(2027, 2, 27, 23, 0);
  assert.equal(daysUntil('2027-03-29', beforeDst), 2);
});

test('urgency separates best-before from hard expiry', () => {
  assert.equal(urgency(null), 'none');
  assert.equal(urgency(-1, 1), 'overdue');
  assert.equal(urgency(-1, 2), 'expired');
  assert.equal(urgency(0), 'today');
  assert.equal(urgency(1), 'soon');
  assert.equal(urgency(3), 'soon');
  assert.equal(urgency(4), 'week');
  assert.equal(urgency(7), 'week');
  assert.equal(urgency(8), 'ok');
});

test('dueBadge picks a readable unit', () => {
  assert.deepEqual(dueBadge(null), { big: '–', small: 'no date' });
  assert.deepEqual(dueBadge(-1), { big: '1', small: 'day past' });
  assert.deepEqual(dueBadge(-4), { big: '4', small: 'days past' });
  assert.deepEqual(dueBadge(0), { big: 'Today', small: '' });
  assert.deepEqual(dueBadge(1), { big: 'Tomorrow', small: '' });
  assert.deepEqual(dueBadge(5), { big: '5', small: 'days left' });
  assert.deepEqual(dueBadge(20), { big: '3', small: 'weeks left' });
  assert.deepEqual(dueBadge(300), { big: '10', small: 'months left' });
  assert.deepEqual(dueBadge(800), { big: '2', small: 'years left' });
});

test('dueSentence reads naturally', () => {
  assert.equal(dueSentence(null), 'No best-before date');
  assert.equal(dueSentence(-1), 'Best before date passed 1 day ago');
  assert.equal(dueSentence(0), 'Best before today');
  assert.equal(dueSentence(9), 'Best before in 9 days');
});

test('sortByDue puts soonest first, undated last, and does not mutate', () => {
  const input = [
    { name: 'Rice', best_before_date: NEVER },
    { name: 'Milk', best_before_date: '2027-01-03' },
    { name: 'Eggs', best_before_date: '2026-12-31' },
    { name: 'Butter', best_before_date: '2027-01-03' },
  ];
  const snapshot = JSON.stringify(input);
  const names = sortByDue(input, today).map((i) => i.name);
  assert.deepEqual(names, ['Eggs', 'Butter', 'Milk', 'Rice']);
  assert.equal(JSON.stringify(input), snapshot);
});

test('formatAmount trims float noise', () => {
  assert.equal(formatAmount(2), '2');
  assert.equal(formatAmount(0.5), '0.5');
  assert.equal(formatAmount(1.2500001), '1.25');
  assert.equal(formatAmount('abc'), '0');
});

test('placeTone understands freezers and common names', () => {
  assert.equal(placeTone({ name: 'Anything', is_freezer: 1 }), 'freezer');
  assert.equal(placeTone({ name: 'Fridge', is_freezer: 0 }), 'fridge');
  assert.equal(placeTone({ name: 'Wine cellar', is_freezer: 0 }), 'cellar');
  assert.equal(placeTone({ name: 'Pantry', is_freezer: 0 }), 'pantry');
  assert.equal(placeTone({ name: 'Garage', is_freezer: 0 }, 1), 'cellar');
});

test('isoDay and inDays use the local calendar, not UTC', () => {
  const lateEvening = new Date(2027, 0, 1, 23, 50);
  assert.equal(isoDay(lateEvening), '2027-01-01');
  assert.equal(inDays(0, lateEvening), '2027-01-01');
  assert.equal(inDays(3, lateEvening), '2027-01-04');
  assert.equal(inDays(30, lateEvening), '2027-01-31');
  assert.equal(inDays(-1, lateEvening), '2026-12-31');
});
