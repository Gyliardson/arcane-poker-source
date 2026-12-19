const MAX_COMMAND_SIZE = 16 * 1024;
const BOOTSTRAP_RETRY_DELAYS = [2_000, 4_000, 8_000, 16_000, 30_000];
const PRIVATE_HEADERS = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};

const failure = (status, detail, message_key) => Response.json({ detail, message_key }, { status, headers: PRIVATE_HEADERS });
const unavailable = (headers = PRIVATE_HEADERS) => Response.json({
  detail: 'O servidor está indisponível. Tente novamente em instantes.',
  message_key: 'errors.serviceUnavailable',
}, { status: 503, headers });
const busy = (headers) => Response.json({
  detail: 'Servidor ocupado. Tente novamente em instantes.',
  message_key: 'errors.serverBusy',
}, { status: 503, headers });

function responseHeaders(response, requestId) {
  const headers = new Headers(PRIVATE_HEADERS);
  const retryAfter = response.headers.get('Retry-After');
  // Retry-After is either a nonnegative delay or an HTTP date.
  if (retryAfter && (/^\d+$/.test(retryAfter) || /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(retryAfter))) {
    headers.set('Retry-After', retryAfter);
  }
  const apiTiming = response.headers.get('Server-Timing');
  if (response.headers.get('X-Request-Id') === requestId && /^arcane_api;dur=\d{1,12}(?:\.\d{1,2})?$/.test(apiTiming ?? '')) {
    headers.set('Server-Timing', apiTiming);
  }
  return headers;
}

function isStarting(response, contentType) {
  if (response.headers.has('Retry-After')) return false;
  return ([200, 202, 503].includes(response.status) && contentType.startsWith('text/html'))
    || ([502, 504].includes(response.status) && !contentType.startsWith('application/json'));
}

async function isPlainOverload(response) {
  // Uvicorn's concurrency guard emits exactly this short response before ASGI.
  if (!response.body) return false;
  const reader = response.body.getReader();
  const expected = 'Service Unavailable';
  const decoder = new TextDecoder();
  let body = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return body + decoder.decode() === expected;
      if (value.byteLength > expected.length - body.length) return false;
      body += decoder.decode(value, { stream: true });
      if (!expected.startsWith(body)) return false;
    }
  } finally {
    await reader.cancel();
  }
}

async function boundedFeedbackBody(stream, signal) {
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const abort = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', abort, { once: true });
  const bytes = new Uint8Array(MAX_COMMAND_SIZE);
  let offset = 0;
  try {
    for (;;) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) return bytes.subarray(0, offset);
      if (offset + value.byteLength > bytes.byteLength) {
        await reader.cancel();
        return null;
      }
      bytes.set(value, offset);
      offset += value.byteLength;
    }
  } finally {
    signal.removeEventListener('abort', abort);
    reader.releaseLock();
  }
}

export async function onRequest({ request, env }) {
  const requestId = crypto.randomUUID();
  const startedAt = performance.now();
  let attempts = 0;
  let originTime = 0;
  const finish = (response, outcome) => {
    const apiTiming = response.headers.get('Server-Timing');
    const timings = [
      `arcane_edge;dur=${Math.round(performance.now() - startedAt)};desc="${outcome}"`,
      `arcane_origin;dur=${Math.round(originTime)}`,
      `arcane_attempts;desc="${attempts}"`,
    ];
    if (apiTiming) timings.push(apiTiming);
    response.headers.set('X-Request-Id', requestId);
    response.headers.set('Server-Timing', timings.join(', '));
    return response;
  };

  const url = new URL(request.url);
  if (url.protocol !== 'https:' || url.origin !== env.ARCANE_WEB_ORIGIN) {
    return finish(failure(403, 'Origem indisponível.'), 'rejected');
  }
  if (!['GET', 'POST'].includes(request.method)) {
    return finish(failure(405, 'Método indisponível.'), 'rejected');
  }
  const origin = request.headers.get('Origin');
  if ((origin && origin !== url.origin) || (request.method === 'POST' && origin !== url.origin)
    || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
    return finish(failure(403, 'Origem indisponível.'), 'rejected');
  }
  if (Number(request.headers.get('Content-Length')) > MAX_COMMAND_SIZE) {
    return finish(failure(413, 'O pedido excede o tamanho permitido.', 'errors.commandTooLarge'), 'rejected');
  }
  const feedback = url.pathname === '/api/feedback';
  const feedbackStatus = url.pathname === '/api/feedback/status';
  if ((feedback && request.method !== 'POST') || (feedbackStatus && request.method !== 'GET')) {
    return finish(failure(405, 'Método indisponível.', 'errors.feedbackUnavailable'), 'rejected');
  }
  if (!/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(env.ARCANE_RENDER_ORIGIN ?? '')
    || !/^[\x21-\x7e]{32,}$/.test(env.ARCANE_EDGE_KEY ?? '')) {
    return finish(unavailable(), 'configuration_error');
  }

  const upstream = new URL(env.ARCANE_RENDER_ORIGIN);
  upstream.pathname = url.pathname;
  upstream.search = url.search;
  const headers = new Headers({
    Accept: 'application/json', 'X-Arcane-Edge-Key': env.ARCANE_EDGE_KEY, 'X-Request-Id': requestId,
  });
  for (const name of ['Authorization', 'Content-Type', 'If-Match', 'Origin', 'Sec-Fetch-Site']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const connectingIp = request.headers.get('CF-Connecting-IP');
  if (connectingIp) headers.set('X-Arcane-Client-IP', connectingIp);

  const bootstrap = request.method === 'GET' && url.pathname === '/api/bootstrap';
  const cancelProgress = new AbortController();
  const signal = AbortSignal.any([request.signal, cancelProgress.signal, AbortSignal.timeout(bootstrap ? 70_000 : 12_000)]);
  async function relay(onStarting) {
    try {
      let body = request.body;
      if (feedback) {
        const media = headers.get('Content-Type') ?? '';
        const encoding = request.headers.get('Content-Encoding');
        if (!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(media) ||
            (encoding && encoding !== 'identity')) {
          return finish(failure(415, 'Formato de envio inválido.', 'errors.feedbackMedia'), 'rejected');
        }
        body = await boundedFeedbackBody(body, signal);
        if (!body) return finish(failure(413, 'O pedido excede o tamanho permitido.', 'errors.commandTooLarge'), 'rejected');
      }
      const options = {
        method: request.method, headers, body, redirect: 'manual', cache: 'no-store', signal,
        ...(body instanceof ReadableStream && { duplex: 'half' }),
      };
      for (;;) {
        signal.throwIfAborted();
        const attemptStartedAt = performance.now();
        attempts++;
        let response;
        try {
          response = await fetch(upstream, options);
        } catch {
          signal.throwIfAborted();
        } finally {
          originTime += performance.now() - attemptStartedAt;
        }

        let outcome = 'transport_error';
        if (response) {
          const contentType = response.headers.get('Content-Type')?.toLowerCase() ?? '';
          const forwarded = responseHeaders(response, requestId);
          if (response.status === 204) return finish(new Response(null, { status: 204, headers: forwarded }), 'application');
          const json = contentType.startsWith('application/json');
          if (response.status < 500 && !(response.status >= 300 && response.status < 400) && json) {
            return finish(new Response(response.body, { status: response.status, headers: forwarded }), 'application');
          }

          if (response.status === 429) {
            await response.body?.cancel();
            return finish(Response.json({
              detail: 'Muitos pedidos seguidos. Aguarde um instante e tente novamente.',
              message_key: 'errors.rateLimited',
            }, { status: 429, headers: forwarded }), 'rate_limited');
          }
          if (response.status === 503 && json) {
            let payload;
            try {
              payload = await response.json();
            } catch {
              return finish(unavailable(forwarded), 'upstream_response');
            }
            if (payload?.message_key === 'errors.serverBusy') return finish(busy(forwarded), 'overload');
            if (payload?.message_key === 'errors.progressUnavailable') {
              return finish(Response.json({
                detail: 'Não foi possível acessar o progresso. Tente novamente.',
                message_key: payload.message_key,
              }, { status: 503, headers: forwarded }), 'application');
            }
            return finish(unavailable(forwarded), 'upstream_response');
          }
          if (response.status === 503 && contentType.startsWith('text/plain')) {
            return await isPlainOverload(response)
              ? finish(busy(forwarded), 'overload')
              : finish(unavailable(forwarded), 'upstream_response');
          }

          await response.body?.cancel();
          outcome = isStarting(response, contentType) ? 'startup_response' : 'upstream_response';
          if (!bootstrap || outcome === 'upstream_response' || attempts > BOOTSTRAP_RETRY_DELAYS.length) {
            return finish(unavailable(forwarded), outcome);
          }
        }

        const retryDelay = BOOTSTRAP_RETRY_DELAYS[attempts - 1];
        if (!bootstrap || retryDelay === undefined) return finish(unavailable(), outcome);
        if (outcome === 'startup_response') onStarting?.();
        await scheduler.wait(retryDelay, { signal });
      }
    } catch {
      return finish(unavailable(), signal.aborted ? 'deadline' : 'edge_error');
    }
  }

  // Only the client that opts in can get a stream, and only after the existing
  // cold-start classifier identifies a retryable startup response.
  if (!bootstrap || request.headers.get('Accept') !== 'application/x-ndjson') return relay();
  let notifyStarting;
  const starting = new Promise(resolve => { notifyStarting = resolve; });
  const result = relay(() => notifyStarting(null));
  const response = await Promise.race([result, starting]);
  if (response !== null) return response;

  const encoder = new TextEncoder();
  const headersOut = new Headers(PRIVATE_HEADERS);
  headersOut.set('Content-Type', 'application/x-ndjson; charset=utf-8');
  const stream = new ReadableStream({
    start(controller) {
      const send = record => controller.enqueue(encoder.encode(JSON.stringify(record) + '\n'));
      send({ state: 'server_boot' });
      void result.then(async final => {
        const body = final.body ? await final.text() : null;
        if (cancelProgress.signal.aborted) return;
        send({ status: final.status, headers: [...final.headers], body });
        controller.close();
      }).catch(error => {
        if (!cancelProgress.signal.aborted) controller.error(error);
      });
    },
    cancel() { cancelProgress.abort(); },
  });
  return new Response(stream, { headers: headersOut });
}
