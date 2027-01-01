import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public/cellarwise/', import.meta.url));
const manifest = JSON.parse(readFileSync(root + 'manifest.webmanifest', 'utf8'));

test('manifest makes the app installable as a standalone app', () => {
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name && manifest.short_name);
  assert.ok(manifest.start_url.startsWith('.'), 'start_url stays relative so any host or path works');
  assert.ok(manifest.scope.startsWith('.'));
});

test('manifest icons exist and cover 192, 512 and maskable', () => {
  for (const icon of manifest.icons) assert.ok(existsSync(root + icon.src), `${icon.src} is missing`);
  const has = (size, purpose) => manifest.icons.some((i) => i.sizes === size && i.purpose === purpose);
  assert.ok(has('192x192', 'any'));
  assert.ok(has('512x512', 'any'));
  assert.ok(has('512x512', 'maskable'));
});

test('index.html links the manifest, icons and service worker', () => {
  const html = readFileSync(root + 'index.html', 'utf8');
  assert.match(html, /rel="manifest" href="manifest\.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon"/);
  assert.match(html, /src="js\/pwa\.js"/);
  assert.ok(existsSync(root + 'sw.js'));
});

test('service worker never touches non-GET or cross-origin requests', () => {
  const sw = readFileSync(root + 'sw.js', 'utf8');
  assert.match(sw, /request\.method !== 'GET'/);
  assert.match(sw, /origin !== self\.location\.origin/);
});
