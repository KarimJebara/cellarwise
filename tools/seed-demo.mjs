#!/usr/bin/env node
// DEV ONLY: fills a *fresh, local* Grocy with fake food so the UI has something to show.
//   node tools/seed-demo.mjs [baseUrl]        (default http://localhost:9283)
//   GROCY_USER / GROCY_PASS override the default admin/admin login.
// Refuses to run if the instance already has products, so it can't pollute real data.

import { inDays as dayOffset } from '../public/cellarwise/js/model.js';

const base = (process.argv[2] ?? 'http://localhost:9283').replace(/\/$/, '');
const user = process.env.GROCY_USER ?? 'admin';
const pass = process.env.GROCY_PASS ?? 'admin';

// [name, place, unit, amount, best-before offset in days (null = no date)]
const DEMO = [
  ['Whole milk', 'Fridge', 'Piece', 2, 2],
  ['Greek yoghurt', 'Fridge', 'Piece', 4, 5],
  ['Eggs', 'Fridge', 'Pack', 1, -1],
  ['Butter', 'Fridge', 'Pack', 2, 12],
  ['Cheddar', 'Fridge', 'Pack', 1, 1],
  ['Chicken breast', 'Freezer', 'Pack', 3, 90],
  ['Garden peas', 'Freezer', 'Pack', 2, 160],
  ['Tomato passata', 'Cellar', 'Piece', 12, 400],
  ['Plum jam (homemade)', 'Cellar', 'Piece', 6, 300],
  ['Potatoes', 'Cellar', 'Pack', 1, 20],
  ['Spaghetti', 'Pantry', 'Pack', 5, 500],
  ['Rice', 'Pantry', 'Pack', 2, 700],
];

let cookie = '';
async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: body ? JSON.stringify(body) : undefined,
    redirect: 'manual',
  });
  if (!res.ok && res.status !== 302) {
    throw new Error(`${method} ${path} -> ${res.status} ${await res.text()}`);
  }
  return res;
}

async function login() {
  const res = await fetch(base + '/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username: user, password: pass }),
    redirect: 'manual',
  });
  const set = res.headers.getSetCookie?.() ?? [];
  cookie = set.map((c) => c.split(';')[0]).join('; ');
  if (!cookie) throw new Error('Login failed: no session cookie returned');
}

const json = async (path) => (await call('GET', path)).json();

await login();
const existing = await json('/api/objects/products');
if (existing.length > 0) {
  console.error(`Refusing to seed: ${existing.length} products already exist.`);
  process.exit(1);
}

const places = new Map((await json('/api/objects/locations')).map((l) => [l.name, l.id]));
for (const [name, is_freezer] of [['Freezer', 1], ['Cellar', 0], ['Pantry', 0]]) {
  if (!places.has(name)) {
    const { created_object_id } = await (await call('POST', '/api/objects/locations', { name, is_freezer })).json();
    places.set(name, created_object_id);
  }
}
const units = new Map((await json('/api/objects/quantity_units')).map((u) => [u.name, u.id]));

for (const [name, place, unit, amount, offset] of DEMO) {
  const location_id = places.get(place);
  const qu = units.get(unit);
  const { created_object_id: id } = await (
    await call('POST', '/api/objects/products', {
      name,
      location_id,
      qu_id_purchase: qu,
      qu_id_stock: qu,
      qu_id_consume: qu,
      qu_id_price: qu,
    })
  ).json();
  await call('POST', `/api/stock/products/${id}/add`, {
    amount,
    transaction_type: 'purchase',
    location_id,
    ...(offset === null ? {} : { best_before_date: dayOffset(offset) }),
  });
  console.log(`+ ${amount} x ${name} -> ${place}`);
}
console.log('Done. Demo data loaded.');
