import { mkdir } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const origin = 'https://arcane-source-ci.pages.dev';
const authOrigin = 'https://arcanetest.supabase.co';
const apiOrigin = process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015';
const dist = process.env.ARCANE_E2E_WEB_DIST;
const evidence = process.env.ARCANE_B1_EVIDENCE;
test.use({ channel: evidence ? 'msedge' : undefined });
test.beforeEach(async ({ context }) => {
  // Page routes serve the build and provider fixtures. Block requests outside those fixtures.
  await context.route('**/*', (route) => route.abort('blockedbyclient'));
});
const authCors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const visitor = {
  id: '29a838bd-f2d2-46f9-89bb-0ccb257b5df5', role: 'authenticated', aud: 'authenticated',
  is_anonymous: true, user_metadata: {}, app_metadata: {},
};

const aboutLicensing = [
  {
    locale: 'pt-BR', heading: 'Privacidade e progresso', historical: 'Aviso histórico da licença MIT',
    scope: 'A licença PolyForm cobre o código próprio elegível, tanto no código-fonte quanto nas novas versões distribuídas do jogo.',
    notice: 'Aviso obrigatório de direitos autorais', libraries: 'Licenças das bibliotecas JavaScript',
  },
  {
    locale: 'en', heading: 'Privacy and progress', historical: 'Historical MIT license notice',
    scope: 'PolyForm covers eligible original code in the source and newly distributed versions of the game.',
    notice: 'Required copyright notice', libraries: 'JavaScript library licenses',
  },
  {
    locale: 'es-419', heading: 'Privacidad y progreso', historical: 'Aviso histórico de la licencia MIT',
    scope: 'La licencia PolyForm cubre el código propio elegible, tanto en el código fuente como en las nuevas versiones distribuidas del juego.',
    notice: 'Aviso obligatorio de derechos de autor', libraries: 'Licencias de las bibliotecas de JavaScript',
  },
];

for (const copy of aboutLicensing) {
  test('About distinguishes the source distribution and historical MIT in ' + copy.locale, async ({ page }) => {
    if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
    const recorded = new Set<string>();
    await page.route(origin + '/**', route => {
      const { pathname } = new URL(route.request().url());
      recorded.add(pathname);
      return route.fulfill({ path: path.join(dist, pathname.slice(1)) });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(locale => localStorage.setItem('arcane_poker_locale', locale), copy.locale);
    await page.goto(origin + '/about.html');
    await expect(page.locator('html')).toHaveAttribute('lang', copy.locale);
    await expect(page.getByRole('heading', { name: copy.heading })).toBeVisible();
    await expect(page.getByText(copy.scope)).toBeVisible();

    const documents = [
      { label: 'PolyForm Noncommercial 1.0.0', filename: 'PolyForm-Noncommercial-1.0.0.txt',
        digest: 'ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8' },
      { label: copy.historical, filename: 'MIT.txt',
        digest: 'a3158d1f44861a7c243cc33e840e2207c54f7a943db75c1ccd23c3bd1c39aaa6' },
      { label: copy.notice, filename: 'NOTICE.txt',
        digest: 'facaddf53f695dc41dc21d2e8631a3fa3cb8d7a649b4808fb812dd9477328d20' },
    ];
    for (const { label, filename, digest } of documents) {
      const link = page.getByRole('link', { name: label, exact: true });
      const href = '/licenses/' + filename;
      await expect(link).toHaveAttribute('href', href);
      await expect(link).toHaveAttribute('target', '_blank');
      const original = await readFile(path.join(dist, href.slice(1)));
      expect(createHash('sha256').update(original).digest('hex')).toBe(digest);
    }
    await expect(page.getByRole('link', { name: copy.libraries, exact: true }))
      .toHaveAttribute('href', '/licenses/THIRD_PARTY_NOTICES.txt');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    expect([...recorded].some(name => name.startsWith('/api/'))).toBe(false);
  });
}

test('the web build includes upstream JavaScript, audio and font notices', async ({ page }) => {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  await page.route(origin + '/**', route => route.fulfill({
    path: path.join(dist, new URL(route.request().url()).pathname.slice(1)),
  }));
  await page.goto(origin + '/about.html');

  const combined = await readFile(path.join(dist, 'licenses', 'THIRD_PARTY_NOTICES.txt'), 'utf8');
  const lock = JSON.parse(await readFile('package-lock.json', 'utf8')) as {
    packages: Record<string, { dev?: boolean; version?: string; license?: string }>;
  };
  for (const [location, dependency] of Object.entries(lock.packages)) {
    if (!location || dependency.dev) continue;
    const pkg = location.slice(location.lastIndexOf('node_modules/') + 'node_modules/'.length);
    if (pkg.startsWith('@fontsource/')) {
      const filename = pkg.slice('@fontsource/'.length) + '-OFL.txt';
      await expect(page.locator('a[href="/licenses/' + filename + '"]')).toHaveCount(1);
      const terms = await readFile(path.join(dist, 'licenses', filename), 'utf8');
      expect(terms).toContain('SIL OPEN FONT LICENSE');
    } else {
      expect(combined).toContain(pkg + '@' + dependency.version + ' | ' + dependency.license + ' |');
    }
  }
  for (const filename of [
    'intl-messageformat-BSD-3-Clause.txt', 'formatjs-icu-messageformat-parser-MIT.txt',
    'formatjs-icu-skeleton-parser-MIT.txt', 'formatjs-fast-memoize-MIT.txt',
  ]) {
    await expect(page.locator('a[href="/licenses/' + filename + '"]')).toHaveCount(1);
    expect(await readFile(path.join(dist, 'licenses', filename), 'utf8')).toContain('Copyright');
  }
  await expect(page.locator('.c22-original-title[href="/licenses/third-party-audio.md"]')).toHaveCount(1);
  const audio = await readFile(path.join(dist, 'licenses', 'third-party-audio.md'), 'utf8');
  expect(audio).toContain('The PolyForm Noncommercial 1.0.0 grant covers eligible original code and recipes');
  const provenance = JSON.parse(await readFile(path.join(dist, 'licenses', 'AUDIO_PROVENANCE_MANIFEST.json'), 'utf8'));
  expect(provenance.source_packs.length).toBeGreaterThan(0);
});

test('web fonts comply with the deployed CSP and audio waits for a trusted gesture', async ({ page, request }) => {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const headers = await readFile(path.join(dist, '_headers'), 'utf8');
  const csp = headers.match(/Content-Security-Policy: (.*)/)?.[1];
  expect(csp?.match(/(?:^|; )font-src [^;]+/)?.[0]).toBe("; font-src 'self'");
  const bootstrap = await (await request.get(`${apiOrigin}/api/bootstrap`)).json();
  bootstrap.profile.settings = { ...bootstrap.profile.settings, muted: false, ambient_volume: 0.35 };
  const fontResponses: number[] = [];
  const autoplayWarnings: string[] = [];
  page.on('response', (response) => {
    if (/\.woff2?$/.test(response.url())) fontResponses.push(response.status());
  });
  page.on('console', (message) => {
    if (/AudioContext.*(?:gesture|autoplay)/i.test(message.text())) autoplayWarnings.push(message.text());
  });
  await page.addInitScript(() => {
    const audioContext = window.AudioContext;
    window.AudioContext = class extends audioContext {
      constructor() {
        super();
        const root = document.documentElement;
        if (root) root.dataset.audioCreated = 'true';
      }
    };
    window.addEventListener('securitypolicyviolation', (event) => {
      if (event.effectiveDirective === 'font-src') document.documentElement.dataset.fontViolation = 'true';
    });
  });
  await page.route(`${origin}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/bootstrap') {
      return route.fulfill({ json: { ...bootstrap, local_tools: false, account: 'none' } });
    }
    return route.fulfill({
      path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)),
      headers: { 'Content-Security-Policy': csp! },
    });
  });

  await page.goto(`${origin}/`);
  await expect(page.getByTestId('main-menu')).toBeVisible();
  const root = page.locator('html');
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  });
  expect(fontResponses.length).toBeGreaterThan(0);
  expect(fontResponses.every((status) => status === 200)).toBe(true);
  await expect(root).not.toHaveAttribute('data-font-violation', 'true');
  await expect(root).not.toHaveAttribute('data-audio-created', 'true');

  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  await expect(root).toHaveAttribute('data-audio-created', 'true');
  await expect.poll(() => page.evaluate(() => (
    window as unknown as { __arcaneAudio: { getState(): { unlocked: boolean; ambientActive: boolean } } }
  ).__arcaneAudio.getState())).toMatchObject({ unlocked: true, ambientActive: true });
  expect(autoplayWarnings).toEqual([]);
});

test('the same threshold signals loading, detected startup, confirmed failure and recovery', async ({ page, request }) => {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const bootstrap = await (await request.get(`${apiOrigin}/api/bootstrap`)).json();
  await page.addInitScript(() => {
    const original = window.fetch.bind(window);
    let intercepted = false;
    window.fetch = (input, init) => {
      if (intercepted || new URL(input instanceof Request ? input.url : String(input), location.href).pathname !== '/api/bootstrap') {
        return original(input, init);
      }
      intercepted = true;
      if (new Headers(init?.headers).get('accept') !== 'application/x-ndjson') throw new Error('Missing bootstrap opt-in');
      const encoder = new TextEncoder();
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          window.addEventListener('test-server-starting', () => {
            controller.enqueue(encoder.encode('{"state":"server_boot"}\n'));
          }, { once: true });
          window.addEventListener('test-server-failed', () => {
            controller.enqueue(encoder.encode(JSON.stringify({
              status: 503, headers: [['Content-Type', 'application/json']], body: '{"detail":"offline"}',
            }) + '\n'));
            controller.close();
          }, { once: true });
        },
      }), { headers: { 'Content-Type': 'application/x-ndjson' } }));
    };
  });
  let release: () => void = () => {};
  const retry = new Promise<void>(resolve => { release = resolve; });
  await page.route(`${origin}/**`, async route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/bootstrap') {
      await retry;
      return route.fulfill({ json: { ...bootstrap, local_tools: false, account: 'none' } });
    }
    return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)) });
  });
  await page.goto(`${origin}/`);
  const crest = page.locator('[data-candle-state]');
  await expect(crest).toHaveAttribute('data-candle-state', 'loading');
  const before = await crest.elementHandle();
  const currentColor = () => crest.locator('.uf-outer-s1').getAttribute('stop-color');
  const loadingColor = await currentColor();
  await expect(page.getByRole('status')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('test-server-starting')));
  await expect(crest).toHaveAttribute('data-candle-state', 'server_boot');
  await expect.poll(currentColor).not.toBe(loadingColor);
  await page.evaluate(() => window.dispatchEvent(new Event('test-server-failed')));
  await expect(crest).toHaveAttribute('data-candle-state', 'error');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(crest).toHaveAttribute('data-candle-state', 'reconnecting');
  expect(await crest.evaluate((node, original) => node === original, before)).toBe(true);
  release();
  await expect(page.getByTestId('main-menu')).toBeVisible();
});

test('bootstrap leaves a blocked cross-tab queue and can be retried', async ({ context, page, request }) => {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const bootstrap = await (await request.get(`${apiOrigin}/api/bootstrap`)).json();
  let reads = 0;
  await page.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    const firstBootstrapDeadline = new AbortController();
    let firstBootstrap = true;
    AbortSignal.timeout = (milliseconds) => {
      if (milliseconds === 95_000 && firstBootstrap) {
        firstBootstrap = false;
        return firstBootstrapDeadline.signal;
      }
      return timeout(milliseconds);
    };
    window.addEventListener('expire-test-bootstrap-deadline', () => {
      firstBootstrapDeadline.abort(new DOMException('Test bootstrap deadline expired', 'TimeoutError'));
    }, { once: true });
  });
  await page.route(`${origin}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/bootstrap') {
      reads++;
      return route.fulfill({ json: { ...bootstrap, local_tools: false, account: 'none' } });
    }
    return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)) });
  });

  const holder = await context.newPage();
  try {
    const lockOrigin = `${origin}/bootstrap-lock-test`;
    await holder.route(lockOrigin, (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    await holder.goto(lockOrigin);
    await holder.evaluate(() => new Promise<void>((acquired) => {
      void navigator.locks.request('arcane-bootstrap', () => new Promise<void>(() => acquired()));
    }));

    await page.goto(`${origin}/`);
    await expect(page.getByRole('status')).toContainText('Conectando ao servidor');
    const queued = () => page.evaluate(async () => (await navigator.locks.query()).pending
      ?.filter((lock) => lock.name === 'arcane-bootstrap').length ?? 0);
    await expect.poll(queued).toBe(1);
    await page.evaluate(() => window.dispatchEvent(new Event('expire-test-bootstrap-deadline')));
    await expect(page.getByRole('alert')).toContainText('Não foi possível conectar ao jogo.');
    await expect.poll(queued).toBe(0);
    expect(reads).toBe(0);
  } finally {
    await holder.close();
  }
  await expect.poll(() => page.evaluate(async () => (await navigator.locks.query()).held
    ?.some((lock) => lock.name === 'arcane-bootstrap') ?? false)).toBe(false);
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByTestId('main-menu')).toBeVisible();
  expect(reads).toBe(1);
});

test('the web build creates a visitor on play, resumes the session and confirms deletion', async ({ page, request }, info) => {
  if (!dist) throw new Error('Build the web profile with the test origins and set ARCANE_E2E_WEB_DIST.');
  const headers = await readFile(path.join(dist, '_headers'), 'utf8');
  const csp = headers.match(/Content-Security-Policy: (.*)/)?.[1];
  expect(csp).toContain(authOrigin);
  const bootstrap = await (await request.get(`${apiOrigin}/api/bootstrap`)).json();
  let visitors = 0;
  let deletes = 0;

  await page.route(`${origin}/**`, async (route) => {
    const url = new URL(route.request().url());
    const token = route.request().headers().authorization;
    if (url.pathname === '/api/bootstrap') {
      return route.fulfill({ json: { ...bootstrap, local_tools: false, account: token ? 'visitor' : 'none',
        web_version: '0.5.3-web.beta.1' } });
    }
    if (url.pathname === '/api/journey/overview') {
      expect(token).toBe('Bearer signed-test-token');
      return route.fulfill({ json: { expedition: null, chronicle: null, records: {} } });
    }
    if (url.pathname === '/api/account/delete') {
      expect(token).toBe('Bearer signed-test-token');
      deletes += 1;
      return route.fulfill({ status: 204 });
    }
    if (url.pathname.startsWith('/api/')) return route.fulfill({ json: { detail: 'Teste de conta' }, status: 503 });
    const file = path.join(dist, url.pathname === '/' ? 'index.html' : url.pathname.slice(1));
    return route.fulfill({ path: file, headers: csp ? { 'Content-Security-Policy': csp } : {} });
  });
  await page.route(`${authOrigin}/auth/v1/**`, async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors });
    if (new URL(route.request().url()).pathname.endsWith('/signup')) {
      visitors += 1;
      expect(route.request().postDataJSON().gotrue_meta_security.captcha_token).toBe('test-challenge');
      return route.fulfill({ headers: authCors, json: { access_token: 'signed-test-token', refresh_token: 'test-refresh',
        expires_in: 3600, token_type: 'bearer', user: visitor } });
    }
    return route.fulfill({ status: 204, headers: authCors });
  });
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', (route) => route.fulfill({
    contentType: 'application/javascript', body: `window.turnstile={
      render(element, options) {
        const size = options.size || 'normal';
        const widget = document.createElement('iframe');
        widget.title = 'Turnstile fixture';
        widget.dataset.fixtureSize = size;
        widget.width = size === 'compact' ? '150' : '300';
        widget.height = size === 'compact' ? '140' : '65';
        widget.style.cssText = 'border:0;background:#20252b;flex-shrink:0';
        element.appendChild(widget);
        options.callback('test-challenge');
        return 'turnstile-fixture';
      },
      remove() { document.querySelector('iframe[data-fixture-size]')?.remove(); },
      reset() {},
    }`,
  }));

  await page.goto(`${origin}/?view=audiolab`);
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await expect(page.getByTestId('btn-open-dev-hub')).toHaveCount(0);
  await page.setViewportSize({ width: 1366, height: 820 });
  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  const account = page.getByRole('dialog', { name: 'Conta' });
  await expect(account).toBeVisible();
  await expect(account.getByRole('button', { name: 'Entrar com o Google' })).toBeVisible();
  const sessionTab = account.getByRole('tab', { name: 'Sessão e ações' });
  const channelsTab = account.getByRole('tab', { name: 'Beta, privacidade e feedback' });
  await sessionTab.focus();
  await page.keyboard.press('ArrowRight');
  await expect(channelsTab).toBeFocused();
  await expect(page.getByText('Sobre a beta web')).toBeVisible();
  await expect(page.getByText('Jogue pôquer tático, sem apostas nem dinheiro real.')).toBeVisible();
  await expect(account.getByRole('link', { name: /Privacidade e créditos/ })).toHaveAttribute('href', '/about.html');
  await expect(account.getByRole('link', { name: /Feedback/ })).toHaveAttribute('href', '/feedback?from=account');
  await page.keyboard.press('Home');
  await expect(sessionTab).toBeFocused();
  for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768]]) {
    await page.setViewportSize({ width, height });
    const bounds = await page.getByRole('dialog').boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
  }
  await page.screenshot({ path: info.outputPath('conta-1024x768.png') });
  await page.keyboard.press('Escape');
  expect(visitors).toBe(0);
  await page.getByTestId('btn-play-grimoire').click();
  await expect(page.getByRole('heading', { name: 'Jogar como visitante' })).toBeVisible();
  await expect(page.getByTestId('web-account-destination')).toContainText('Duelo Livre');
  const widget = page.locator('iframe[title="Turnstile fixture"]');
  await expect(widget).toHaveAttribute('data-fixture-size', 'normal');
  await page.setViewportSize({ width: 320, height: 568 });
  await expect(widget).toHaveAttribute('data-fixture-size', 'compact');
  expect(await widget.evaluate((node) => {
    const widgetBounds = node.getBoundingClientRect();
    const wellBounds = node.parentElement!.getBoundingClientRect();
    return widgetBounds.left >= wellBounds.left && widgetBounds.right <= wellBounds.right;
  })).toBe(true);
  await page.screenshot({ path: info.outputPath('conta-visitante-turnstile-320x568.png') });
  expect(visitors).toBe(0);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page).toHaveURL(`${origin}/?view=grimoire`);
  expect(visitors).toBe(1);

  await page.setViewportSize({ width: 1366, height: 820 });
  await page.goto(`${origin}/`);
  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Vincular conta do Google' })).toBeVisible();
  expect(visitors).toBe(1);
  await page.screenshot({ path: info.outputPath('conta-visitante-desktop-1366x820.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: info.outputPath('conta-visitante-mobile-390x844.png') });
  await page.setViewportSize({ width: 1366, height: 820 });
  await channelsTab.click();
  await page.screenshot({ path: info.outputPath('conta-canais-desktop-1366x820.png') });
  await sessionTab.click();
  await page.getByRole('button', { name: 'Sair da conta', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Cancelar', exact: true })).toBeFocused();
  await expect(channelsTab).toBeDisabled();
  await page.keyboard.press('Shift+Tab');
  await expect(sessionTab).toBeFocused();
  await page.keyboard.press('End');
  await expect(sessionTab).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: 'Confirmar saída' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sair da conta', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Excluir conta e dados' }).click();
  await expect(page.getByRole('button', { name: 'Cancelar', exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Excluir conta e dados' })).toBeFocused();
  await page.getByRole('button', { name: 'Excluir conta e dados' }).click();
  expect(deletes).toBe(0);
  await page.screenshot({ path: info.outputPath('conta-exclusao-desktop-1366x820.png') });
  await page.getByRole('button', { name: 'Confirmar exclusão' }).click();
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(deletes).toBe(1);
  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Entrar com o Google' })).toBeVisible();
});

for (const revoked of [false, true]) {
  test(`bootstrap recovers from a rejected token with a ${revoked ? 'revoked' : 'valid'} refresh token`, async ({ page, request }) => {
    if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
    const bootstrap = await (await request.get(`${apiOrigin}/api/bootstrap`)).json();
    const rejected = 'Sua sessão expirou. Volte ao menu para continuar.';
    const readTokens: (string | undefined)[] = [];
    const authRequests: string[] = [];
    let deletes = 0;

    await page.addInitScript((user) => {
      if (sessionStorage.getItem('test-session-initialized')) return;
      sessionStorage.setItem('test-session-initialized', 'true');
      localStorage.setItem('arcane-web-account', JSON.stringify({
        access_token: 'rejected-token', refresh_token: 'initial-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600, user,
      }));
    }, visitor);
    await page.route(`${origin}/**`, (route) => {
      const { pathname } = new URL(route.request().url());
      const token = route.request().headers().authorization;
      if (pathname === '/api/bootstrap') {
        readTokens.push(token);
        if (token === 'Bearer rejected-token') return route.fulfill({ status: 401, json: { detail: rejected } });
        return route.fulfill({ json: { ...bootstrap, local_tools: false, account: token ? 'visitor' : 'none' } });
      }
      if (pathname === '/api/journey/overview') {
        expect(token).toBe('Bearer renewed-token');
        return route.fulfill({ json: { expedition: null, chronicle: null, records: {} } });
      }
      if (pathname === '/api/account/delete') {
        deletes += 1;
        return route.fulfill({ status: 401, json: { detail: rejected } });
      }
      return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)) });
    });
    await page.route(`${authOrigin}/auth/v1/**`, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors });
      const url = new URL(route.request().url());
      authRequests.push(url.pathname);
      if (url.pathname.endsWith('/logout')) return route.fulfill({ status: 204, headers: authCors });
      expect(url.searchParams.get('grant_type')).toBe('refresh_token');
      expect(route.request().postDataJSON().refresh_token).toBe('initial-refresh');
      return revoked
        ? route.fulfill({ status: 403, headers: { ...authCors, 'X-Supabase-Api-Version': '2024-01-01',
          'Access-Control-Expose-Headers': 'X-Supabase-Api-Version' }, json: { code: 'session_not_found', message: 'Session closed' } })
        : route.fulfill({ headers: authCors, json: { access_token: 'renewed-token', refresh_token: 'next-refresh',
          expires_in: 3600, token_type: 'bearer', user: visitor } });
    });

    await page.goto(`${origin}/`);
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await page.getByRole('button', { name: 'Conta', exact: true }).click();
    if (revoked) {
      await expect(page.getByRole('button', { name: 'Entrar com o Google' })).toBeVisible();
      expect(readTokens).toEqual(['Bearer rejected-token', undefined]);
      expect(authRequests).toEqual(['/auth/v1/token', '/auth/v1/logout']);
      expect(await page.evaluate(() => localStorage.getItem('arcane-web-account'))).toBeNull();
    } else {
      await expect(page.getByRole('button', { name: 'Vincular conta do Google' })).toBeVisible();
      await page.getByRole('button', { name: 'Excluir conta e dados' }).click();
      await page.getByRole('button', { name: 'Confirmar exclusão' }).click();
      await expect(page.getByText(rejected)).toBeVisible();
      expect(deletes).toBe(1);
      expect(readTokens).toEqual(['Bearer rejected-token', 'Bearer renewed-token']);
      expect(authRequests).toEqual(['/auth/v1/token']);
    }
  });
}

for (const conflict of [false, true]) {
  test(`Google linking ${conflict ? 'keeps the visitor when the identity is taken' : 'returns to the same player through PKCE'}`, async ({ page, request }) => {
    if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
    const bootstrap = await (await request.get(`${apiOrigin}/api/bootstrap`)).json();
    const providerPage = 'https://oauth.arcane.test/confirm';
    const oldToken = 'visitor-token';
    const linkedToken = 'linked-token';
    const calls: string[] = [];
    const reads: (string | undefined)[] = [];
    let challenge: string | null = null;

    await page.addInitScript(({ user, accessToken, appOrigin }) => {
      if (location.origin !== appOrigin || sessionStorage.getItem('test-session-initialized')) return;
      sessionStorage.setItem('test-session-initialized', 'true');
      localStorage.setItem('arcane-web-account', JSON.stringify({
        access_token: accessToken, refresh_token: 'visitor-refresh',
        expires_at: Math.floor(Date.now() / 1000) + 3600, user,
      }));
    }, { user: visitor, accessToken: oldToken, appOrigin: origin });

    await page.route(`${origin}/**`, (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === '/api/bootstrap') {
        const token = route.request().headers().authorization;
        reads.push(token);
        const account = token === `Bearer ${linkedToken}` ? 'registered' : token ? 'visitor' : 'none';
        return route.fulfill({ json: { ...bootstrap, local_tools: false, account } });
      }
      if (pathname === '/api/journey/overview') {
        return route.fulfill({ json: { expedition: null, chronicle: null, records: {} } });
      }
      expect(pathname.startsWith('/api/')).toBe(false);
      return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)) });
    });

    await page.route(`${authOrigin}/auth/v1/**`, (route) => {
      const authRequest = route.request();
      if (authRequest.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors });
      const url = new URL(authRequest.url());
      calls.push(url.pathname);
      if (url.pathname.endsWith('/identities/authorize')) {
        expect(authRequest.headers().authorization).toBe(`Bearer ${oldToken}`);
        expect(url.searchParams.get('provider')).toBe('google');
        expect(url.searchParams.get('redirect_to')).toBe(`${origin}/`);
        expect(url.searchParams.get('code_challenge_method')).toBe('s256');
        challenge = url.searchParams.get('code_challenge');
        expect(challenge).toBeTruthy();
        return route.fulfill({ headers: authCors, json: { url: providerPage } });
      }
      if (url.pathname.endsWith('/logout')) {
        expect(authRequest.headers().authorization).toBe(`Bearer ${linkedToken}`);
        expect(url.searchParams.get('scope')).toBe('local');
        return route.fulfill({ status: 204, headers: authCors });
      }
      expect(conflict).toBe(false);
      expect(url.pathname).toBe('/auth/v1/token');
      expect(url.searchParams.get('grant_type')).toBe('pkce');
      const { auth_code: code, code_verifier: verifier } = authRequest.postDataJSON();
      expect(code).toBe('google-test-code');
      expect(createHash('sha256').update(verifier).digest('base64url')).toBe(challenge);
      return route.fulfill({ headers: authCors, json: { access_token: linkedToken, refresh_token: 'linked-refresh',
        expires_in: 3600, token_type: 'bearer', user: { ...visitor, is_anonymous: false } } });
    });

    const callback = `${origin}/${conflict ? '?error=invalid_request&error_code=identity_already_exists' : '?code=google-test-code'}`;
    await page.route(providerPage, (route) => route.fulfill({ contentType: 'text/html',
      body: `<script>location.replace(${JSON.stringify(callback)})</script>` }));

    await page.goto(`${origin}/`);
    await page.getByRole('button', { name: 'Conta', exact: true }).click();
    const callbackBootstrap = page.waitForResponse(`${origin}/api/bootstrap`);
    await page.getByRole('button', { name: 'Vincular conta do Google' }).click();
    await callbackBootstrap;
    if (conflict) {
      await expect(page.getByRole('alert')).toContainText('Seu progresso de visitante continua disponível nesta sessão.');
      await expect(page.getByRole('button', { name: 'Vincular conta do Google' })).toBeVisible();
      expect(calls).toEqual(['/auth/v1/user/identities/authorize']);
      expect(reads).toEqual([`Bearer ${oldToken}`, `Bearer ${oldToken}`]);
    } else {
      await expect(page.getByTestId('main-menu')).toBeVisible();
      await page.getByRole('button', { name: 'Conta', exact: true }).click();
      await expect(page.getByRole('dialog')).toContainText('Você está na sua conta.');
      expect(reads).toEqual([`Bearer ${oldToken}`, `Bearer ${linkedToken}`]);
      const logoutBootstrap = page.waitForResponse(`${origin}/api/bootstrap`);
      await page.getByRole('button', { name: 'Sair da conta', exact: true }).click();
      await logoutBootstrap;
      await page.getByRole('button', { name: 'Conta', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Entrar com o Google' })).toBeVisible();
      expect(calls).toEqual(['/auth/v1/user/identities/authorize', '/auth/v1/token', '/auth/v1/logout']);
      expect(reads.at(-1)).toBeUndefined();
    }
    await expect(page).toHaveURL(`${origin}/`);
  });
}

test.describe('Portal mobile on the web build', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  for (const [lang, accountName, closeName] of [
    ['pt-BR', 'Conta', 'Fechar'], ['en', 'Account', 'Close'], ['es-419', 'Cuenta', 'Cerrar'],
  ]) {
    test('the real viewport receives touches and Conta restores focus in ' + lang, async ({ page, request }, info) => {
      if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
      const bootstrap = await (await request.get(apiOrigin + '/api/bootstrap')).json();
      const csp = (await readFile(path.join(dist, '_headers'), 'utf8')).match(/Content-Security-Policy: (.*)/)?.[1];
      await page.addInitScript(preferred => localStorage.setItem('arcane_poker_locale', preferred), lang);
      await page.route('**/*', route => route.abort());
      await page.route('https://challenges.cloudflare.com/**', route => route.fulfill({
        contentType: 'application/javascript',
        body: 'window.turnstile={render(){return "audit"},remove(){},reset(){}}',
      }));
      await page.route(origin + '/**', route => {
        const { pathname } = new URL(route.request().url());
        if (pathname === '/api/bootstrap') {
          return route.fulfill({ json: { ...bootstrap, local_tools: false, account: 'none',
            profile: { ...bootstrap.profile, settings: { ...bootstrap.profile.settings,
              animation_speed: 'reduced', reduced_motion: true, muted: true } } } });
        }
        if (pathname === '/api/grimoire/catalog') return route.fetch({ url: apiOrigin + pathname }).then(response => route.fulfill({response}));
        return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)),
          headers: csp ? { 'Content-Security-Policy': csp } : {} });
      });
      const menu = page.getByTestId('main-menu');
      const dialog = page.getByRole('dialog');
      await page.goto(origin);
      await expect(menu).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);

      for (const trigger of [
        page.getByTestId('btn-open-codex'),
        page.getByTestId('btn-open-settings'),
        page.getByRole('button', { name: accountName, exact: true }),
        page.getByTestId('btn-play-chronicle'),
        page.getByTestId('btn-play-expedition'),
        page.getByTestId('btn-play-grimoire'),
      ]) {
        const target = await trigger.evaluate((node) => {
          window.scrollTo(0, window.scrollY + node.getBoundingClientRect().top - 110);
          const rect = node.getBoundingClientRect();
          const x = (rect.left + rect.right) / 2;
          const y = (rect.top + rect.bottom) / 2;
          return { x, y, width: rect.width, height: rect.height, fullyInside:
            rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight,
            hit: node.contains(document.elementFromPoint(x, y)),
            horizontalScroll: window.scrollX || node.closest('.pm-root')!.scrollLeft };
        });
        expect(target).toMatchObject({ fullyInside: true, hit: true, horizontalScroll: 0 });
        expect(target.height).toBeGreaterThanOrEqual(44);
        await page.touchscreen.tap(target.x, target.y);
        await expect(dialog).toBeVisible();
        expect(await dialog.evaluate(node => node.matches('dialog:modal') && node.contains(document.activeElement))).toBe(true);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await expect(trigger).toBeFocused();
      }

      for (const [width, height] of [[390, 844], [320, 568]]) {
        await page.setViewportSize({ width, height });
        for (const utility of ['settings', 'codex']) {
          const trigger = page.getByTestId('btn-open-' + utility);
          await trigger.tap();
          const panel = page.getByTestId(utility + '-modal');
          const close = panel.getByRole('button', { name: closeName, exact: true });
          await expect(close).toBeVisible();
          const target = await close.evaluate(node => {
            const bounds = node.getBoundingClientRect();
            const x = bounds.left + bounds.width / 2;
            const y = bounds.top + bounds.height / 2;
            return { x, y, fits: bounds.left >= 0 && bounds.right <= innerWidth
              && bounds.top >= 0 && bounds.bottom <= innerHeight,
            hit: node.contains(document.elementFromPoint(x, y)) };
          });
          expect(target, utility + ' close at ' + width + 'px').toMatchObject({ fits: true, hit: true });
          await page.touchscreen.tap(target.x, target.y);
          await expect(panel).toHaveCount(0);
          await expect(trigger).toBeFocused();
        }
        // Verify consolidated Account modal fits cleanly with >= 44px touch Close and 0 running animations in Reduced Motion
        const accTrigger = page.getByRole('button', { name: accountName, exact: true });
        await accTrigger.tap();
        const accDialog = page.getByTestId('web-account-modal');
        await expect(accDialog).toBeVisible();
        const accMetrics = await accDialog.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          const closeBtn = node.querySelector('[data-dialog-focus]') as HTMLElement | null;
          const closeRect = closeBtn?.getBoundingClientRect();
          const runningAnims = node.getAnimations({ subtree: true }).filter(a => a.playState === 'running').length;
          return {
            overflowX: node.scrollWidth - node.clientWidth,
            fitsX: rect.left >= -1 && rect.right <= innerWidth + 1,
            closeHeight: closeRect ? Math.round(closeRect.height) : 0,
            runningAnims,
          };
        });
        expect(accMetrics.overflowX, 'account overflow at ' + width + 'px').toBeLessThanOrEqual(1);
        expect(accMetrics.fitsX, 'account fitsX at ' + width + 'px').toBe(true);
        expect(accMetrics.closeHeight, 'account close height at ' + width + 'px').toBeGreaterThanOrEqual(44);
        expect(accMetrics.runningAnims, 'account reduced motion at ' + width + 'px').toBe(0);
        await accDialog.getByRole('button', { name: closeName, exact: true }).tap();
        await expect(accDialog).toHaveCount(0);
        await expect(accTrigger).toBeFocused();
      }
      await page.setViewportSize({ width: 390, height: 844 });

      await page.evaluate(() => window.scrollTo(0, 0));
      if (evidence) await mkdir(evidence, { recursive: true });
      const file = 'portal-touch-' + lang + '.png';
      await page.screenshot({ path: evidence ? path.join(evidence, file) : info.outputPath(file), fullPage: true });
    });
  }
});

test('cached web build keeps Codex rules usable across the onboarding API rollout and rollback', async ({ page, request }) => {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const payload = await (await request.get(apiOrigin + '/api/bootstrap')).json();
  const reference = await (await request.get(apiOrigin + '/api/rules/reference')).json();
  let supportsOnboarding = false;
  await page.route(origin + '/**', route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/bootstrap') {
      const bootstrap = { ...payload, account: 'none', local_tools: false };
      delete bootstrap.chronicles_onboarding;
      if (supportsOnboarding) bootstrap.chronicles_onboarding = true;
      return route.fulfill({ json: bootstrap });
    }
    if (pathname === '/api/rules/reference') {
      return supportsOnboarding ? route.fulfill({ json: reference })
        : route.fulfill({ status: 404, json: { detail: 'Not Found' } });
    }
    if (pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
    return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)) });
  });

  const chronicle = page.getByTestId('btn-play-chronicle');
  const openRules = async () => {
    await page.getByRole('button', { name: /^Códice/ }).click();
    await page.getByRole('tab', { name: 'Regras, Arquétipos e Modificadores' }).click();
  };
  await page.goto(origin);
  await expect(chronicle.getByTestId('chronicles-recommendation')).toHaveCount(0);
  await openRules();
  await expect(page.getByRole('heading', { name: 'Regras da mesa' })).toBeVisible();
  await expect(page.getByTestId('codex-hand-reference')).toHaveCount(0);

  supportsOnboarding = true;
  await page.reload();
  await expect(chronicle.getByTestId('chronicles-recommendation')).toHaveText('Comece aqui · Recomendada');
  await openRules();
  await expect(page.getByTestId('codex-hand-reference').locator('ol > li')).toHaveCount(10);
  await page.keyboard.press('Escape');

  supportsOnboarding = false;
  await openRules();
  await expect(page.getByRole('heading', { name: 'Regras da mesa' })).toBeVisible();
  await expect(page.getByTestId('codex-hand-reference')).toHaveCount(0);
});
