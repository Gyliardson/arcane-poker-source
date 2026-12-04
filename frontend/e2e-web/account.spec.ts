import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const origin = process.env.VITE_WEB_ORIGIN ?? 'https://arcane-source-ci.pages.dev';
const authOrigin = 'https://arcanetest.supabase.co';
const apiOrigin = process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015';
const dist = process.env.ARCANE_E2E_WEB_DIST;
const authCors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const visitor = {
  id: '29a838bd-f2d2-46f9-89bb-0ccb257b5df5', role: 'authenticated', aud: 'authenticated',
  is_anonymous: true, user_metadata: {}, app_metadata: {},
};

test('About uses the selected language and serves the internationalization notices', async ({ page }) => {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const recorded = new Set<string>();
  await page.route(`${origin}/**`, route => {
    const { pathname } = new URL(route.request().url());
    recorded.add(pathname);
    return route.fulfill({ path: path.join(dist, pathname.slice(1)) });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem('arcane_poker_locale', 'es-419'));
  await page.goto(`${origin}/about.html`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-419');
  await expect(page.getByRole('heading', { name: 'Privacidad y progreso' })).toBeVisible();
  await expect(page.getByText('Licencias de internacionalización', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect([...recorded].some(name => name.startsWith('/api/'))).toBe(false);
  for (const filename of [
    'intl-messageformat-BSD-3-Clause.txt', 'formatjs-icu-messageformat-parser-MIT.txt',
    'formatjs-icu-skeleton-parser-MIT.txt', 'formatjs-fast-memoize-MIT.txt',
  ]) {
    const content = await readFile(path.join(dist, 'licenses', filename), 'utf8');
    expect(content).toContain('Copyright');
    await expect(page.locator(`a[href="/licenses/${filename}"]`)).toHaveCount(1);
  }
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

test('bootstrap leaves a blocked cross-tab queue and can be retried', async ({ page, request }) => {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const bootstrap = await (await request.get(`${apiOrigin}/api/bootstrap`)).json();
  let reads = 0;
  await page.addInitScript(() => {
    const timeout = AbortSignal.timeout.bind(AbortSignal);
    AbortSignal.timeout = (milliseconds) => timeout(milliseconds === 95_000 ? 500 : milliseconds);
    void navigator.locks.request('arcane-bootstrap', () => new Promise<void>((release) => {
      window.addEventListener('release-test-bootstrap-lock', () => release(), { once: true });
    }));
  });
  await page.route(`${origin}/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/bootstrap') {
      reads++;
      return route.fulfill({ json: { ...bootstrap, local_tools: false, account: 'none' } });
    }
    return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)) });
  });

  await page.goto(`${origin}/`);
  await expect(page.getByRole('status')).toContainText('Conectando ao servidor');
  await expect(page.getByRole('alert')).toContainText('Não foi possível comunicar com o servidor.');
  expect(reads).toBe(0);
  await page.evaluate(() => window.dispatchEvent(new Event('release-test-bootstrap-lock')));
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
    contentType: 'application/javascript', body: `window.turnstile={render(e,o){o.callback('test-challenge');return 'id'},remove(){},reset(){}}`,
  }));

  await page.goto(`${origin}/?view=audiolab`);
  await expect(page.getByTestId('main-menu')).toBeVisible();
  await expect(page.getByTestId('btn-open-dev-hub')).toHaveCount(0);
  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar com o Google' })).toBeVisible();
  await page.getByText('Sobre a beta web').click();
  await expect(page.getByText('Jogue pôquer tático, sem apostas nem dinheiro real.')).toBeVisible();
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
  expect(visitors).toBe(0);
  await page.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(page).toHaveURL(`${origin}/?view=grimoire`);
  expect(visitors).toBe(1);

  await page.goto(`${origin}/`);
  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Vincular conta do Google' })).toBeVisible();
  expect(visitors).toBe(1);
  await page.getByRole('button', { name: 'Excluir conta e dados' }).click();
  expect(deletes).toBe(0);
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
