import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  LookupError,
  barcodeVariants,
  composeName,
  expandUpcE,
  isStoreInternal,
  hasValidCheckDigit,
  lookupProduct,
  normaliseScan,
} from '../public/cellarwise/js/barcode.js';

const SKYR = '4337185761638'; // K-Classic Skyr natur, a Kaufland own brand

test('check digits: valid codes pass, single-digit misreads fail', () => {
  assert.ok(hasValidCheckDigit(SKYR));
  assert.ok(hasValidCheckDigit('4063367321276'));
  assert.ok(hasValidCheckDigit('042100005264')); // UPC-A
  assert.ok(hasValidCheckDigit('96385074')); // EAN-8
  assert.equal(hasValidCheckDigit('4337185761639'), false);
  assert.equal(hasValidCheckDigit('12345'), false);
  assert.equal(hasValidCheckDigit('abcdefghijklm'), false);
});

test('normaliseScan accepts product codes and rejects everything else', () => {
  assert.equal(normaliseScan(SKYR), SKYR);
  assert.equal(normaliseScan(` ${SKYR}\n`), SKYR);
  assert.equal(normaliseScan('4337185761639'), null, 'bad check digit is a misread');
  assert.equal(normaliseScan('https://example.com/menu'), null);
  assert.equal(normaliseScan('hello'), null);
  assert.equal(normaliseScan(''), null);
  assert.equal(normaliseScan(undefined), null);
});

test('normaliseScan reads GS1 QR codes (Digital Link and element strings)', () => {
  assert.equal(normaliseScan(`https://id.example.com/01/0${SKYR}/10/LOT1?17=270131`), SKYR);
  assert.equal(normaliseScan(`(01)0${SKYR}(17)270131`), SKYR);
  assert.equal(normaliseScan('https://id.example.com/01/04337185761639'), null);
});

test('UPC-E codes are expanded to UPC-A', () => {
  assert.equal(expandUpcE('04252614'), '042100005264');
  assert.equal(normaliseScan('04252614'), '042100005264');
  assert.equal(normaliseScan('01234565'), '01234565', 'a code that is also a valid EAN-8 stays EAN-8');
  assert.equal(expandUpcE('21234565'), null);
});

test('barcodeVariants covers UPC-A and EAN-13 spellings', () => {
  assert.deepEqual(barcodeVariants('042100005264'), ['042100005264', '0042100005264']);
  assert.deepEqual(barcodeVariants('0042100005264'), ['0042100005264', '042100005264']);
  assert.deepEqual(barcodeVariants(SKYR), [SKYR]);
});

test('composeName puts brand, pack name and size together once', () => {
  assert.equal(composeName({ product_name: 'Skyr natur', brands: 'K-Classic', quantity: '500g' }), 'K-Classic Skyr natur 500 g');
  assert.equal(composeName({ product_name: 'Milbona Skyr', brands: 'Milbona,Lidl', quantity: '450 g' }), 'Milbona Skyr 450 g');
  assert.equal(composeName({ product_name: 'Haferflocken 500 g', brands: 'Milsani', quantity: '500 g' }), 'Milsani Haferflocken 500 g');
  assert.equal(composeName({ product_name: '  Bio\tMilch ', brands: '', quantity: '' }), 'Bio Milch');
  assert.equal(composeName({ generic_name: 'Skyrjoghurt', brands: 'K-Classic' }), 'K-Classic Skyrjoghurt');
  assert.equal(composeName({ brands: 'K-Classic' }), 'K-Classic');
  assert.equal(composeName({}), null);
  assert.ok(composeName({ product_name: 'x'.repeat(500) }).length <= 120);
});

const reply = (status, body) => async () => ({ status, json: async () => body });

test('lookupProduct returns the composed name and stores', async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    return { status: 200, json: async () => ({ status: 1, product: { product_name: 'Skyr natur', brands: 'K-Classic', quantity: '500 g', stores: 'Kaufland' } }) };
  };
  assert.deepEqual(await lookupProduct(SKYR, fetchImpl), { name: 'K-Classic Skyr natur 500 g', stores: 'Kaufland' });
  assert.match(seen[0], /^https:\/\/world\.openfoodfacts\.org\/api\/v2\/product\/4337185761638\?fields=/);
});

test('lookupProduct asks for the 13-digit spelling of a UPC-A code first', async () => {
  const seen = [];
  const fetchImpl = async (url) => {
    seen.push(url);
    return { status: 404, json: async () => ({ status: 0 }) };
  };
  assert.equal(await lookupProduct('042100005264', fetchImpl), null);
  assert.match(seen[0], /product\/0042100005264\?/);
  assert.match(seen[1], /product\/042100005264\?/);
});

test('lookupProduct: not found is null, trouble is a LookupError', async () => {
  assert.equal(await lookupProduct(SKYR, reply(404, { status: 0 })), null);
  await assert.rejects(() => lookupProduct(SKYR, reply(429, {})), (e) => e instanceof LookupError && /busy/.test(e.message));
  await assert.rejects(() => lookupProduct(SKYR, async () => { throw new TypeError('offline'); }), LookupError);
  await assert.rejects(() => lookupProduct(SKYR, async () => ({ status: 503, json: async () => { throw new Error('html'); } })), LookupError);
});

test('shop-internal label codes are never looked up', () => {
  assert.ok(isStoreInternal('2000000000008'));
  assert.ok(isStoreInternal('2812345000002'));
  assert.ok(isStoreInternal('212345000009'));
  assert.equal(isStoreInternal(SKYR), false);
  assert.equal(isStoreInternal('96385074'), false);
  assert.equal(isStoreInternal('0042100005264'), false);
});
