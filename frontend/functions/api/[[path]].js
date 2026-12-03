const MAX_COMMAND_SIZE = 16 * 1024;
const BOOTSTRAP_RETRY_DELAYS = [2_000, 4_000, 8_000, 16_000, 30_000];
const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

const failure = (status, detail) => Response.json({ detail }, { status, headers: PRIVATE_HEADERS });
const unavailable = () => failure(503, 'O servidor está indisponível. Tente novamente em instantes.');

function isStarting(response, contentType) {
  return ([200, 202].includes(response.status) && contentType.startsWith('text/html'))
    || ([502, 503, 504].includes(response.status) && !contentType.startsWith('application/json'));
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.protocol !== 'https:' || url.origin !== env.ARCANE_WEB_ORIGIN) {
    return failure(403, 'Origem indisponível.');
  }
  if (!['GET', 'POST'].includes(request.method)) return failure(405, 'Método indisponível.');
  const origin = request.headers.get('Origin');
  if ((origin && origin !== url.origin) || (request.method === 'POST' && origin !== url.origin)
    || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return failure(403, 'Origem indisponível.');
  }
  if (Number(request.headers.get('Content-Length')) > MAX_COMMAND_SIZE) {
    return failure(413, 'O pedido excede o tamanho permitido.');
  }
  if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(env.ARCANE_RENDER_ORIGIN ?? '')
    || !/^[\x21-\x7e]{32,}$/.test(env.ARCANE_EDGE_KEY ?? '')) {
    return unavailable();
  }

  const upstream = new URL(env.ARCANE_RENDER_ORIGIN);
  upstream.pathname = url.pathname;
  upstream.search = url.search;
  const headers = new Headers({ Accept: 'application/json', 'X-Arcane-Edge-Key': env.ARCANE_EDGE_KEY });
  for (const name of ['Authorization', 'Content-Type', 'If-Match', 'Origin', 'Sec-Fetch-Site']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const bootstrap = request.method === 'GET' && url.pathname === '/api/bootstrap';
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(bootstrap ? 70_000 : 12_000)]);
  const options = {
    method: request.method, headers, body: request.body, redirect: 'manual', cache: 'no-store',
    signal,
    ...(request.body && { duplex: 'half' }),
  };

  const startedAt = Date.now();
  let attempts = 0;
  let originTime = 0;
  const finish = (response, outcome) => {
    if (bootstrap) {
      response.headers.set('Server-Timing', [
        `arcane_edge;dur=${Date.now() - startedAt};desc="${outcome}"`,
        `arcane_origin;dur=${originTime}`,
        `arcane_attempts;desc="${attempts}"`,
      ].join(', '));
    }
    return response;
  };

  try {
    for (;;) {
      signal.throwIfAborted();
      const attemptStartedAt = Date.now();
      attempts++;
      let response;
      try {
        response = await fetch(upstream, options);
      } catch {
        signal.throwIfAborted();
      } finally {
        originTime += Date.now() - attemptStartedAt;
      }

      let outcome = 'transport_error';
      if (response) {
        const contentType = response.headers.get('Content-Type')?.toLowerCase() ?? '';
        if (response.status === 204) return finish(new Response(null, { status: 204, headers: PRIVATE_HEADERS }), 'application');
        if (response.status < 500 && !(response.status >= 300 && response.status < 400)
          && contentType.startsWith('application/json')) {
          return finish(new Response(response.body, { status: response.status, headers: PRIVATE_HEADERS }), 'application');
        }

        await response.body?.cancel();
        outcome = isStarting(response, contentType) ? 'startup_response' : 'upstream_response';
        if (outcome === 'upstream_response') return finish(unavailable(), outcome);
      }

      const retryDelay = BOOTSTRAP_RETRY_DELAYS[attempts - 1];
      if (!bootstrap || retryDelay === undefined) return finish(unavailable(), outcome);
      await scheduler.wait(retryDelay, { signal });
    }
  } catch {
    return finish(unavailable(), signal.aborted ? 'deadline' : 'edge_error');
  }
}
