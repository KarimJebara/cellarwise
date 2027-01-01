// Thin client for the Grocy REST API. Same origin, so the Grocy session cookie does the auth.
import { NEVER, isoDay } from './model.js';

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

const TIMEOUT_MS = 15_000;

/** Lets the app show the sign-in screen when the session runs out mid-task. */
function announceSignedOut() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('cellarwise:signed-out'));
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ApiError('Can’t reach the server. Check your connection and try again.', 0);
  }
  if (res.status === 401) {
    announceSignedOut();
    throw new ApiError('Please sign in.', 401);
  }
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body, handled below */
  }
  if (!res.ok) {
    throw new ApiError(data?.error_message ?? `Something went wrong (${res.status}).`, res.status);
  }
  return data;
}

const get = (path) => request('GET', path);
const post = (path, body = {}) => request('POST', path, body);

/** Sign in with Grocy's own login form endpoint. Resolves when a session exists. */
export async function login(username, password, stayLoggedIn = false) {
  const form = new URLSearchParams({ username, password });
  if (stayLoggedIn) form.set('stay_logged_in', 'on');
  // Grocy answers a successful login with a redirect to its home page. We don't want that page,
  // only the session cookie, so don't follow it.
  try {
    await fetch('/login', { method: 'POST', credentials: 'same-origin', body: form, redirect: 'manual' });
  } catch {
    throw new ApiError('Can’t reach the server. Check your connection and try again.', 0);
  }
  try {
    await get('/system/info');
  } catch (err) {
    if (err.status === 401) throw new ApiError('That username or password is not right.', 401);
    throw err;
  }
}

const today = () => isoDay(new Date());

export const api = {
  session: () => get('/system/info'),
  places: () => get('/objects/locations'),
  products: () => get('/objects/products'),
  units: () => get('/objects/quantity_units'),
  entries: (placeId) => get(`/stock/locations/${placeId}/entries`),

  consume: (productId, amount, { placeId, spoiled = false } = {}) =>
    post(`/stock/products/${productId}/consume`, {
      amount,
      transaction_type: 'consume',
      spoiled,
      ...(placeId ? { location_id: placeId } : {}),
    }),

  // Scoped to a place, not to one stock entry: a place can hold several entries with different dates.
  open: (productId, amount, placeId) =>
    post(`/stock/products/${productId}/open`, { amount, ...(placeId ? { location_id: placeId } : {}) }),

  transfer: (productId, amount, fromId, toId) =>
    post(`/stock/products/${productId}/transfer`, { amount, location_id_from: fromId, location_id_to: toId }),

  add: (productId, { amount, bestBefore, placeId }) =>
    post(`/stock/products/${productId}/add`, {
      amount,
      transaction_type: 'purchase',
      purchased_date: today(),
      // Always explicit: leaving it out makes Grocy stamp today's date on products without a default.
      best_before_date: bestBefore || NEVER,
      ...(placeId ? { location_id: placeId } : {}),
    }),

  undo: (transactionId) => post(`/stock/transactions/${transactionId}/undo`),

  productByBarcode: (code) => get(`/stock/products/by-barcode/${encodeURIComponent(code)}`),
  lookupBarcode: (code) => get(`/stock/barcodes/external-lookup/${encodeURIComponent(code)}?add=true`),

  createProduct: ({ name, placeId, unitId }) =>
    post('/objects/products', {
      name,
      location_id: placeId,
      qu_id_purchase: unitId,
      qu_id_stock: unitId,
      qu_id_consume: unitId,
      qu_id_price: unitId,
    }),
  addBarcode: (productId, barcode) => post('/objects/product_barcodes', { product_id: productId, barcode }),
};

/** The transaction id to undo the last stock booking, or null. */
export function transactionOf(bookings) {
  return Array.isArray(bookings) && bookings.length > 0 ? (bookings[0].transaction_id ?? null) : null;
}
