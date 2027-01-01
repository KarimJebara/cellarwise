#!/usr/bin/env node
// Dev server: serves the new UI at /cellarwise/ and proxies everything else to a running Grocy,
// so the browser sees one origin (cookies just work, no CORS).
//   node tools/dev-server.mjs                      -> http://localhost:8787/cellarwise/
//   GROCY_URL=http://localhost:9283 PORT=8787 node tools/dev-server.mjs
//   DEV_LOGIN=admin:admin node tools/dev-server.mjs   (optional) sign in to Grocy for the browser,
//                                                      handy for screenshots and automated checks.
// Dev only. It binds to loopback and refuses requests whose Host header is not loopback, which
// blocks DNS-rebinding attacks from web pages open in the same browser.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/cellarwise');
const upstream = new URL(process.env.GROCY_URL ?? 'http://localhost:9283');
const port = Number(process.env.PORT ?? 8787);
const allowedHosts = new Set([`localhost:${port}`, `127.0.0.1:${port}`, `[::1]:${port}`]);
const devLogin = process.env.DEV_LOGIN ?? '';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

let devCookie = '';

async function serveStatic(relative, res) {
  const target = path.resolve(root, relative || 'index.html');
  if (target !== root && !target.startsWith(root + path.sep)) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  try {
    const body = await readFile(target);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(target)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}

function proxy(req, res) {
  // Keep the browser's Host header so Grocy builds redirects that point back at this proxy.
  const headers = { ...req.headers };
  if (devCookie) headers.cookie = devCookie;
  const forward = http.request(
    { hostname: upstream.hostname, port: upstream.port, path: req.url, method: req.method, headers },
    (upRes) => {
      res.writeHead(upRes.statusCode ?? 502, upRes.headers);
      upRes.pipe(res);
    },
  );
  forward.setTimeout(30_000, () => forward.destroy(new Error('upstream timed out')));
  forward.on('error', (err) => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end(`Grocy is not reachable at ${upstream.origin}: ${err.message}`);
  });
  res.on('close', () => forward.destroy());
  req.pipe(forward);
}

async function signInForDev() {
  const [username, ...rest] = devLogin.split(':');
  const res = await fetch(new URL('/login', upstream), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ username, password: rest.join(':') }),
    redirect: 'manual',
  });
  devCookie = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  if (!devCookie) throw new Error('DEV_LOGIN failed: Grocy returned no session cookie');
}

const server = http.createServer((req, res) => {
  if (!allowedHosts.has(req.headers.host ?? '')) {
    res.writeHead(421, { 'Content-Type': 'text/plain' }).end('Misdirected request');
    return;
  }
  const { pathname } = new URL(req.url ?? '/', 'http://local');
  if (pathname === '/cellarwise') {
    res.writeHead(302, { Location: '/cellarwise/' }).end();
  } else if (pathname.startsWith('/cellarwise/')) {
    let relative;
    try {
      relative = decodeURIComponent(pathname.slice('/cellarwise/'.length));
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain' }).end('Bad request');
      return;
    }
    serveStatic(relative, res).catch(() => res.writeHead(500).end('Server error'));
  } else {
    proxy(req, res);
  }
});

if (devLogin) await signInForDev();
server.listen(port, '127.0.0.1', () => {
  console.log(`Cellarwise dev server: http://localhost:${port}/cellarwise/   (Grocy: ${upstream.origin}${devLogin ? ', auto-login on' : ''})`);
});
