import assert from 'node:assert/strict';
import test from 'node:test';
import { onRequest } from '../functions/api/[[path]].js';

const origin = 'https://arcane-source-ci.pages.dev';
const env = {
  ARCANE_WEB_ORIGIN: origin,
  ARCANE_RENDER_ORIGIN: 'https://arcane-source-ci-fixture.onrender.com',
  ARCANE_EDGE_KEY: 'proxy-test-key-with-more-than-32-bytes',
};
const uuid4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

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
    assert.match(result.headers.get('X-Request-Id'), uuid4);
    assert.match(result.headers.get('Server-Timing'), /arcane_attempts;desc="0"/);
  }
});

test('feedback bounds streamed requests and refuses unsupported media before contacting Render', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected upstream call'); });
  const headers = { Origin: origin, 'Content-Type': 'application/json' };
  const input = new ReadableStream({ start(controller) {
    controller.enqueue(new Uint8Array(9_000));
    controller.enqueue(new Uint8Array(9_000));
    controller.close();
  } });
  const cases = [
    [new Request(`${origin}/api/feedback`, { method: 'POST', headers, body: input, duplex: 'half' }), 413],
    [new Request(`${origin}/api/feedback`, { method: 'POST', body: '{}', headers: { ...headers, 'Content-Encoding': 'gzip' } }), 415],
    [new Request(`${origin}/api/feedback`, { method: 'POST', body: '{}', headers: { ...headers, 'Content-Type': 'text/plain' } }), 415],
    [new Request(`${origin}/api/feedback`), 405],
  ];
  for (const [request, expected] of cases) {
    const response = await onRequest({ request, env });
    assert.equal(response.status, expected);
    assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  }
  assert.equal(fetch.mock.callCount(), 0);
});

test('feedback forwards one request and preserves Retry-After without carrying cookies', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(options.headers.get('Cookie'), null);
    assert.equal(options.headers.get('Authorization'), 'Bearer fixture');
    assert.equal(new TextDecoder().decode(options.body), '{"fixture":true}');
    return Response.json({ detail: 'Rate limited', message_key: 'errors.feedbackRateLimited' }, {
      status: 429, headers: { 'Retry-After': '73' },
    });
  });
  const request = new Request(`${origin}/api/feedback`, {
    method: 'POST', body: '{"fixture":true}', headers: {
      Origin: origin, 'Content-Type': 'application/json', Cookie: 'unused=1', Authorization: 'Bearer fixture',
    },
  });
  const response = await onRequest({ request, env });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '73');
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(fetch.mock.callCount(), 1);
});

test('API strips browser cookies and proxy headers and injects the origin key', async (t) => {
  const browserId = crypto.randomUUID();
  let requestId;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.href, `${env.ARCANE_RENDER_ORIGIN}/api/journey/starter/core?mode=expedition`);
    assert.equal(options.redirect, 'manual');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.headers.get('X-Arcane-Edge-Key'), env.ARCANE_EDGE_KEY);
    assert.equal(options.headers.get('If-Match'), '"revision:1"');
    assert.equal(options.headers.get('Authorization'), 'Bearer test');
    assert.equal(options.headers.get('Cookie'), null);
    assert.equal(options.headers.get('X-Forwarded-Host'), null);
    assert.equal(options.headers.get('X-Arcane-Client-IP'), '192.0.2.21');
    requestId = options.headers.get('X-Request-Id');
    assert.match(requestId, uuid4);
    assert.notEqual(requestId, browserId);
    return Response.json({ detail: 'A mesa mudou.' }, { status: 412, headers: {
      'Set-Cookie': 'unexpected=1', 'X-Request-Id': requestId, 'Server-Timing': 'arcane_api;dur=1.23',
    } });
  });
  const request = new Request(`${origin}/api/journey/starter/core?mode=expedition`, {
    method: 'POST', body: '{}', headers: {
      Origin: origin, Cookie: 'private=1', Authorization: 'Bearer test', 'If-Match': '"revision:1"',
      'X-Arcane-Edge-Key': 'browser-header', 'X-Forwarded-Host': 'other.example',
      'X-Arcane-Client-IP': '203.0.113.6', 'CF-Connecting-IP': '192.0.2.21',
      'X-Request-Id': browserId,
    },
  });
  const result = await onRequest({ request, env });
  assert.equal(result.status, 412);
  assert.equal(result.headers.get('Set-Cookie'), null);
  assert.equal(result.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(result.headers.get('X-Request-Id'), requestId);
  assert.match(result.headers.get('Server-Timing'), /arcane_attempts;desc="1", arcane_api;dur=1\.23$/);
  assert.deepEqual(await result.json(), { detail: 'A mesa mudou.' });
});

test('bootstrap waits through Render HTML and gateway responses without changing authorization', async (t) => {
  const loading = new Response('<html>Starting</html>', { headers: { 'Content-Type': 'text/html' } });
  const queue = [loading, new Response('Bad gateway', { status: 502 }), Response.json({ account: 'visitor' })];
  const waits = [];
  const signals = new Set();
  const requestIds = new Set();
  mockScheduler(t, async (delay, { signal }) => {
    waits.push(delay);
    assert.equal(loading.bodyUsed, true);
    signals.add(signal);
  });
  t.mock.method(globalThis, 'fetch', async (_url, { headers, signal }) => {
    assert.equal(headers.get('Authorization'), 'Bearer test');
    requestIds.add(headers.get('X-Request-Id'));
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
  assert.deepEqual([...requestIds], [result.headers.get('X-Request-Id')]);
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

test('bootstrap progress reports a detected startup during the existing wait and preserves the final response', async (t) => {
  let resume;
  const waits = [];
  mockScheduler(t, delay => {
    waits.push(delay);
    return new Promise(resolve => { resume = resolve; });
  });
  const originFetch = t.mock.method(globalThis, 'fetch', async () =>
    originFetch.mock.callCount() === 0
      ? new Response('<html>Starting</html>', { headers: { 'Content-Type': 'text/html' } })
      : Response.json({ error: 'server_busy' }, { status: 429, headers: { 'Retry-After': '12' } }));
  const request = new Request(`${origin}/api/bootstrap`, { headers: { Accept: 'application/x-ndjson' } });
  const response = await onRequest({ request, env });
  assert.match(response.headers.get('Content-Type'), /^application\/x-ndjson/);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  assert.deepEqual(JSON.parse((await reader.read()).value), { state: 'server_boot' });
  assert.equal(originFetch.mock.callCount(), 1);
  resume();
  const final = JSON.parse((await reader.read()).value);
  assert.equal(final.status, 429);
  assert.equal(new Headers(final.headers).get('Retry-After'), '12');
  assert.deepEqual(JSON.parse(final.body), { error: 'server_busy' });
  assert.equal((await reader.read()).done, true);
  assert.deepEqual(waits, [2_000]);
  assert.equal(originFetch.mock.callCount(), 2);
});

test('opted-in bootstrap still returns plain JSON for a warm or immediately failed request', async (t) => {
  const originFetch = t.mock.method(globalThis, 'fetch', async () =>
    originFetch.mock.callCount() === 0 ? Response.json({ account: 'visitor' }) : Response.json({ detail: 'Denied' }, { status: 403 }));
  const request = new Request(`${origin}/api/bootstrap`, { headers: { Accept: 'application/x-ndjson' } });
  for (const [status, body] of [[200, { account: 'visitor' }], [403, { detail: 'Denied' }]]) {
    const response = await onRequest({ request, env });
    assert.equal(response.status, status);
    assert.match(response.headers.get('Content-Type'), /^application\/json/);
    assert.deepEqual(await response.json(), body);
  }
  assert.equal(originFetch.mock.callCount(), 2);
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
  assert.match(failedMutation.headers.get('Server-Timing'), /desc="transport_error".*arcane_attempts;desc="1"/);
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

test('overload and retry instructions are preserved without additional origin requests', async (t) => {
  const retryDate = 'Wed, 09 Dec 2026 00:00:00 GMT';
  const responses = [
    new Response('Service Unavailable', { status: 503 }),
    Response.json({ message_key: 'errors.serverBusy' }, { status: 503, headers: { 'Retry-After': '2' } }),
    new Response('Rate limited', { status: 429, headers: { 'Retry-After': retryDate } }),
    new Response('<html>Maintenance</html>', { status: 503, headers: { 'Retry-After': '120', 'Content-Type': 'text/html' } }),
    new Response('Provider unavailable', { status: 503 }),
  ];
  const fetch = t.mock.method(globalThis, 'fetch', async () => responses.shift());
  const waits = [];
  mockScheduler(t, async (delay) => waits.push(delay));
  for (const [status, key, retryAfter] of [
    [503, 'errors.serverBusy', null],
    [503, 'errors.serverBusy', '2'],
    [429, 'errors.rateLimited', retryDate],
    [503, 'errors.serviceUnavailable', '120'],
    [503, 'errors.serviceUnavailable', null],
  ]) {
    const result = await onRequest({ request: new Request(`${origin}/api/bootstrap`), env });
    assert.equal(result.status, status);
    assert.equal((await result.json()).message_key, key);
    assert.equal(result.headers.get('Retry-After'), retryAfter);
    assert.match(result.headers.get('Server-Timing'), /arcane_attempts;desc="1"/);
  }
  assert.equal(fetch.mock.callCount(), 5);
  assert.deepEqual(waits, []);
});

test('readiness and empty responses expose only correlated, numeric API timing', async (t) => {
  const responses = [
    (id) => Response.json({ status: 'ready' }, { headers: {
      'X-Request-Id': id, 'Server-Timing': 'arcane_api;dur=6.00',
    } }),
    () => Response.json({ status: 'ready' }, { headers: {
      'X-Request-Id': crypto.randomUUID(), 'Server-Timing': 'arcane_api;dur=3.21',
    } }),
    (id) => new Response(null, { status: 204, headers: {
      'X-Request-Id': id, 'Server-Timing': 'arcane_api;dur=0.25, private;desc="private-marker"',
      'Set-Cookie': 'private-cookie-marker',
    } }),
  ];
  const requestIds = [];
  t.mock.method(globalThis, 'fetch', async (_url, { headers }) => {
    const requestId = headers.get('X-Request-Id');
    requestIds.push(requestId);
    return responses.shift()(requestId);
  });
  const requests = [
    new Request(`${origin}/api/ready`),
    new Request(`${origin}/api/ready`),
    new Request(`${origin}/api/account/delete`, { method: 'POST', headers: { Origin: origin } }),
  ];
  for (const [index, request] of requests.entries()) {
    const result = await onRequest({ request, env });
    assert.equal(result.status, index < 2 ? 200 : 204);
    assert.equal(result.headers.get('X-Request-Id'), requestIds[index]);
    assert.equal(result.headers.get('Set-Cookie'), null);
    const timing = result.headers.get('Server-Timing');
    if (index === 0) assert.match(timing, /arcane_api;dur=6\.00$/);
    else assert.doesNotMatch(timing, /arcane_api|private-marker/);
  }
  assert.equal(new Set(requestIds).size, 3);
});
