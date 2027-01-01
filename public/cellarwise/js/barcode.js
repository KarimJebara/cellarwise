// Barcode helpers: read what a camera or a QR code gives us, check it, and look the product up
// in Open Food Facts (a free, community database that covers most Aldi, Lidl and Kaufland own brands).

export const LOOKUP_HOST = 'https://world.openfoodfacts.org';
const LOOKUP_TIMEOUT_MS = 8000;
const MAX_NAME_LENGTH = 120;

export class LookupError extends Error {}

/** GTIN check digit (EAN-8, UPC-A, EAN-13 and GTIN-14 all use the same rule). */
export function hasValidCheckDigit(digits) {
  if (!/^\d+$/.test(digits) || ![8, 12, 13, 14].includes(digits.length)) return false;
  const body = digits.slice(0, -1);
  let sum = 0;
  for (let i = 0; i < body.length; i += 1) {
    const fromRight = body.length - 1 - i;
    sum += Number(body[i]) * (fromRight % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/** Expand an 8-digit UPC-E code to the 12-digit UPC-A it stands for, or null. */
export function expandUpcE(code) {
  if (!/^[01]\d{7}$/.test(code)) return null;
  const [ns, a, b, c, d, e, f] = code.slice(0, 7);
  const last = code[7];
  let body;
  if ('012'.includes(f)) body = `${ns}${a}${b}${f}0000${c}${d}${e}`;
  else if (f === '3') body = `${ns}${a}${b}${c}00000${d}${e}`;
  else if (f === '4') body = `${ns}${a}${b}${c}${d}00000${e}`;
  else body = `${ns}${a}${b}${c}${d}${e}0000${f}`;
  return `${body}${last}`;
}

function digitsFrom(raw) {
  const text = String(raw ?? '').trim();
  if (/^\d+$/.test(text)) return text;
  // GS1 Digital Link QR codes: https://example.com/01/<gtin>/...
  try {
    const match = new URL(text).pathname.match(/\/01\/(\d{8,14})(?:\/|$)/);
    if (match) return match[1];
  } catch {
    // not a URL: fall through
  }
  // GS1 element string, for example "(01)04337185761638(17)270131"
  const element = text.match(/^\(01\)(\d{14})/);
  return element ? element[1] : null;
}

/**
 * What a scan or a typed number really is: a valid product barcode as digits, or null.
 * Rejects misreads (bad check digit) and QR codes that are not product codes.
 */
export function normaliseScan(raw) {
  const digits = digitsFrom(raw);
  if (!digits) return null;
  if (hasValidCheckDigit(digits)) return digits.length === 14 && digits.startsWith('0') ? digits.slice(1) : digits;
  const expanded = digits.length === 8 ? expandUpcE(digits) : null;
  return expanded && hasValidCheckDigit(expanded) ? expanded : null;
}

/**
 * Codes starting with 2 (EAN-13 prefixes 20-29, UPC-A "2") are reserved for a shop's own labels:
 * deli, bakery, loose produce, weighed goods. Every shop reuses them for different items, so
 * a database lookup would return somebody else's product.
 */
export function isStoreInternal(code) {
  return (code.length === 13 || code.length === 12) && code.startsWith('2');
}

/** The spellings one barcode can be stored under (UPC-A is an EAN-13 with a leading 0). */
export function barcodeVariants(code) {
  const variants = [code];
  const add = (value) => {
    if (!variants.includes(value)) variants.push(value);
  };
  if (code.length < 13) add(code.padStart(13, '0'));
  if (code.length === 13 && code.startsWith('0')) add(code.slice(1));
  return variants;
}

const tidy = (text) =>
  String(text ?? '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const squash = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function tidyQuantity(quantity) {
  const text = tidy(quantity);
  const match = text.match(/^(\d+(?:[.,]\d+)?)\s*([\p{L}µ]+)$/u);
  return match ? `${match[1]} ${match[2]}` : text;
}

/** "K-Classic Skyr natur 500 g": brand, the name as printed on the pack, and the pack size. */
export function composeName(product) {
  const base = tidy(product.product_name) || tidy(product.generic_name);
  const brand = tidy(String(product.brands ?? '').split(',')[0]);
  const quantity = tidyQuantity(product.quantity);
  if (!base && !brand) return null;

  const parts = [];
  if (brand && !squash(base).includes(squash(brand))) parts.push(brand);
  if (base) parts.push(base);
  if (quantity && !squash(base).includes(squash(quantity))) parts.push(quantity);
  return parts.join(' ').slice(0, MAX_NAME_LENGTH).trim();
}

async function fetchProduct(code, fetchImpl) {
  const fields = 'product_name,generic_name,brands,quantity,stores';
  let response;
  try {
    response = await fetchImpl(`${LOOKUP_HOST}/api/v2/product/${encodeURIComponent(code)}?fields=${fields}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
  } catch {
    throw new LookupError('Couldn’t reach the product database.');
  }
  if (response.status === 429) throw new LookupError('The product database is busy. Try again in a minute.');
  let data = null;
  try {
    data = await response.json();
  } catch {
    // an error page instead of JSON
  }
  if (data?.status === 1 && data.product) return data.product;
  if (response.status === 404 || data?.status === 0) return null; // not in the database
  throw new LookupError('The product database gave an unexpected answer.');
}

/**
 * Look a barcode up. Returns { name, stores } if it is known, null if it is not,
 * and throws LookupError when the database could not be asked.
 */
export async function lookupProduct(code, fetchImpl = fetch.bind(globalThis)) {
  // Open Food Facts stores UPC-A and short codes as 13 digits, so ask for that spelling first.
  const candidates = [...new Set([code.padStart(13, '0'), code])];
  for (const variant of candidates) {
    const product = await fetchProduct(variant, fetchImpl);
    const name = product && composeName(product);
    if (name) return { name, stores: tidy(product.stores).slice(0, 60) };
  }
  return null;
}
