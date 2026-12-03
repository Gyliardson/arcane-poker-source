import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from '../functions/api/[[path]].js';

const origin = 'https://arcane-source-ci.pages.dev';
const env = {
  ARCANE_WEB_ORIGIN: origin,
  ARCANE_RENDER_ORIGIN: 'https://arcane-source-ci-fixture.onrender.com',
  ARCANE_EDGE_KEY: 'proxy-test-key-with-more-than-32-bytes',
};

function mockScheduler(t, wait) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'scheduler');
  Object.defineProperty(globalThis, 'scheduler', { configurable: true, value: { wait } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'scheduler', original);
    else delete globalThis.scheduler;
  });
}

test('API requires the configured host and mutation origin', async () => {
  for (const request of [
    new Request('https://other.example/api/bootstrap'),
    new Request(`${origin}/api/settings`, { method: 'POST' }),
    new Request(`${origin}/api/settings`, { method: 'POST', headers: { Origin: 'https://other.example' } }),
    new Request(`${origin}/api/bootstrap`, { headers: { 'Sec-Fetch-Site': 'cross-site' } }),
  ]) {
    const result = await onRequest({ request, env });
    assert.equal(result.status, 403);
    assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  }
});

test('API strips browser cookies and proxy headers and injects the origin key', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, `${env.ARCANE_RENDER_ORIGIN}/api/journey/starter/core?mode=expedition`);
    assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.get('X-Arcane-Edge-Key'), env.ARCANE_EDGE_KEY);
    assert.equal(options.headers.get('If-Match'), '"revision:1"');
    assert.equal(options.headers.get('Authorization'), 'Bearer test');
    assert.equal(options.headers.get('Cookie'), null);
    assert.equal(options.headers.get('X-Forwarded-Host'), null);
    return Response.json({ detail: 'A mesa mudou.' }, { status: 412, headers: { 'Set-Cookie': 'unexpected=1' } });
  });
  const request = new Request(`${origin}/api/journey/starter/core?mode=expedition`, {
    method: 'POST', body: '{}', headers: {
      Origin: origin, Cookie: 'private=1', Authorization: 'Bearer test', 'If-Match': '"revision:1"',
      'X-Arcane-Edge-Key': 'browser-header', 'X-Forwarded-Host': 'other.example',
    },
  });
  const result = await onRequest({ request, env });
  assert.equal(result.status, 412);
  assert.equal(result.headers.get('Set-Cookie'), null);
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  assert.deepEqual(await result.json(), { detail: 'A mesa mudou.' });
});

test('bootstrap waits through Render HTML and gateway responses without changing authorization', async (t) => {
  const loading = new Response('<html>Starting</html>', { headers: { 'Content-Type': 'text/html' } });
  const queue = [loading, new Response('Bad gateway', { status: 502 }), Response.json({ account: 'visitor' })];
  const waits = [];
  const signals = new Set();
  mockScheduler(t, async (delay, { signal }) => {
    waits.push(delay);
    assert.equal(loading.bodyUsed, true);
    signals.add(signal);
  });
  t.mock.method(globalThis, 'fetch', async (_url, { headers, signal }) => {
    assert.equal(headers.get('Authorization'), 'Bearer test');
    signals.add(signal);
    return queue.shift();
  });
  const request = new Request(`${origin}/api/bootstrap`, { headers: { Authorization: 'Bearer test' } });
  const result = await onRequest({ request, env });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  assert.match(result.headers.get('Server-Timing'), /arcane_edge;dur=\d+;desc="application", arcane_origin;dur=\d+, arcane_attempts;desc="3"/);
  assert.deepEqual(await result.json(), { account: 'visitor' });
  assert.deepEqual(waits, [2_000, 4_000]);
  assert.equal(signals.size, 1);
});

test('bootstrap retries stop after five waits or when the request aborts', async (t) => {
  const waits = [];
  const controller = new AbortController();
  mockScheduler(t, async (delay, { signal }) => {
    waits.push(delay);
    if (waits.length === 6) controller.abort();
    signal.throwIfAborted();
  });
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 504 }));
  const result = await onRequest({ request: new Request(`${origin}/api/bootstrap`), env });
  assert.equal(result.status, 503);
  assert.equal(fetch.mock.callCount(), 6);
  assert.deepEqual(waits, [2_000, 4_000, 8_000, 16_000, 30_000]);

  const request = new Request(`${origin}/api/bootstrap`, { signal: controller.signal });
  const aborted = await onRequest({ request, env });
  assert.equal(aborted.status, 503);
  assert.match(aborted.headers.get('Server-Timing'), /desc="deadline"/);
  assert.equal(fetch.mock.callCount(), 7);
});

test('only bootstrap retries an origin transport failure', async (t) => {
  let calls = 0;
  const waits = [];
  mockScheduler(t, async (delay) => { waits.push(delay); });
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    if (calls !== 3) throw new TypeError('fetch failed');
    return Response.json({ account: 'none' });
  });

  const mutation = new Request(`${origin}/api/settings`, { method: 'POST', body: '{}', headers: { Origin: origin } });
  const failedMutation = await onRequest({ request: mutation, env });
  assert.equal(failedMutation.status, 503);
  assert.equal(failedMutation.headers.get('Server-Timing'), null);
  assert.equal(calls, 1);

  const bootstrap = await onRequest({ request: new Request(`${origin}/api/bootstrap`), env });
  assert.equal(bootstrap.status, 200);
  assert.match(bootstrap.headers.get('Server-Timing'), /arcane_attempts;desc="2"/);
  assert.deepEqual(waits, [2_000]);
});

test('redirects, application errors, and cold mutations never retry', async (t) => {
  const queue = [
    Response.redirect('https://other.example'),
    Response.json({ detail: 'Capacity exhausted' }, { status: 503 }),
    new Response('<html>Starting</html>', { headers: { 'Content-Type': 'text/html' } }),
  ];
  let waits = 0;
  mockScheduler(t, async () => { waits++; });
  const fetch = t.mock.method(globalThis, 'fetch', async () => queue.shift());
  for (const request of [
    new Request(`${origin}/api/bootstrap`),
    new Request(`${origin}/api/bootstrap`),
    new Request(`${origin}/api/settings`, { method: 'POST', body: '{}', headers: { Origin: origin } }),
  ]) {
    const result = await onRequest({ request, env });
    assert.equal(result.status, 503);
    assert.equal(result.headers.get('Location'), null);
    assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  }
  assert.equal(fetch.mock.callCount(), 3);
  assert.equal(waits, 0);
});
