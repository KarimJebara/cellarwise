import test from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError, transactionOf } from '../public/cellarwise/js/api.js';

/** Replace global fetch with a recorder that returns the given response. */
function mockFetch({ status = 200, body = '' } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return calls;
}

test('add with a date sends it, and "no date" sends the explicit never-expires date', async () => {
  let calls = mockFetch({ body: [] });
  await api.add(7, { amount: 2, bestBefore: '2027-02-01', placeId: 3 });
  assert.equal(calls[0].url, '/api/stock/products/7/add');
  assert.equal(calls[0].body.best_before_date, '2027-02-01');
  assert.equal(calls[0].body.location_id, 3);
  assert.equal(calls[0].body.amount, 2);

  // Regression: omitting the date made Grocy stamp today's date, so items showed as due today.
  calls = mockFetch({ body: [] });
  await api.add(7, { amount: 1, bestBefore: '', placeId: 3 });
  assert.equal(calls[0].body.best_before_date, '2999-12-31');
});

test('open is scoped to a place and never to a single stock entry', async () => {
  const calls = mockFetch({ body: [] });
  await api.open(5, 2, 4);
  assert.equal(calls[0].url, '/api/stock/products/5/open');
  assert.equal(calls[0].body.amount, 2);
  assert.equal(calls[0].body.location_id, 4);
  assert.equal('stock_entry_id' in calls[0].body, false);
});

test('consume and transfer send the expected payloads', async () => {
  let calls = mockFetch({ body: [] });
  await api.consume(1, 2, { placeId: 9, spoiled: true });
  assert.deepEqual(calls[0].body, { amount: 2, transaction_type: 'consume', spoiled: true, location_id: 9 });

  calls = mockFetch({ body: [] });
  await api.transfer(1, 3, 9, 10);
  assert.deepEqual(calls[0].body, { amount: 3, location_id_from: 9, location_id_to: 10 });
});

test('errors: 401 is recognisable, server messages are surfaced, network failure is friendly', async () => {
  mockFetch({ status: 401, body: '' });
  await assert.rejects(api.places(), (e) => e instanceof ApiError && e.status === 401);

  mockFetch({ status: 400, body: { error_message: 'Amount must be > 0' } });
  await assert.rejects(api.products(), (e) => e.status === 400 && e.message === 'Amount must be > 0');

  globalThis.fetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(api.units(), (e) => e.status === 0 && /reach the server/.test(e.message));
});

test('transactionOf reads the first booking id and tolerates junk', () => {
  assert.equal(transactionOf([{ transaction_id: 'abc' }]), 'abc');
  assert.equal(transactionOf([]), null);
  assert.equal(transactionOf(null), null);
  assert.equal(transactionOf({}), null);
});

test('unknown barcode (400) is distinguishable from a network failure', async () => {
  mockFetch({ status: 400, body: { error_message: 'No product with barcode found' } });
  await assert.rejects(api.productByBarcode('123'), (e) => e.status === 400);
  globalThis.fetch = async () => {
    throw new TypeError('offline');
  };
  await assert.rejects(api.productByBarcode('123'), (e) => e.status === 0);
});
