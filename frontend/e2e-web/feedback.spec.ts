import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const origin = 'https://arcane-source-ci.pages.dev';
const authOrigin = 'https://arcanetest.supabase.co';
const apiOrigin = process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015';
const receipt = '29a838bd-f2d2-46f9-89bb-0ccb257b5df5';
const authCors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };

async function seedAccount(page: Page, locale = 'en', user = 'owner-one') {
  await page.addInitScript(({ locale, user }) => {
    localStorage.setItem('arcane_poker_locale', locale);
    localStorage.setItem('arcane-web-account', JSON.stringify({
      access_token: `${user}-token`, refresh_token: `${user}-refresh`, expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: 'bearer',
      user: { id: user, aud: 'authenticated', role: 'authenticated', is_anonymous: false, user_metadata: {}, app_metadata: {} },
    }));
  }, { locale, user });
}

async function fillReport(page: Page, category = 'bug') {
  await page.locator(`#feedback-category label:has(input[value="${category}"])`).click();
  await page.locator('#feedback-title').fill('Synthetic report');
  await page.locator('#feedback-message').fill('A local test report. <b>Text stays literal.</b>');
}

test.beforeEach(async ({ page, request }) => {
  const dist = process.env.ARCANE_E2E_WEB_DIST;
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const bootstrap = await (await request.get(apiOrigin + '/api/bootstrap')).json();
  await page.route('**/*', route => route.abort('blockedbyclient'));
  await page.route(origin + '/**', route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/bootstrap') return route.fulfill({ json: { ...bootstrap, account: 'none', local_tools: false } });
    if (pathname === '/api/feedback/status') return route.fulfill({ json: { contact_enabled: false } });
    if (pathname.startsWith('/api/')) return route.abort('blockedbyclient');
    const file = pathname === '/' ? 'index.html' : ['/about', '/feedback'].includes(pathname) ? pathname.slice(1) + '.html' : pathname.slice(1);
    return route.fulfill({ path: path.join(dist, file) });
  });
});

test('Portal, Account and About link to feedback and the unsubmitted draft starts no Auth or game API', async ({ page }) => {
  await page.goto(origin);
  const portal = page.getByTestId('main-menu');
  await expect(portal.getByTestId('menu-secondary-actions').getByRole('link', { name: 'Feedback' }))
    .toHaveAttribute('href', '/feedback?from=portal');
  await expect(portal.locator('footer a[href*="/feedback"]')).toHaveCount(0);
  await expect(portal.getByTestId('menu-primary-actions').getByRole('button')).toHaveCount(3);
  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  const account = page.getByRole('dialog', { name: 'Conta' });
  await account.getByRole('tab', { name: 'Beta, privacidade e feedback' }).click();
  await expect(account.getByRole('link', { name: 'Feedback' })).toHaveAttribute('href', '/feedback?from=account');
  await account.locator('a[href="/about.html"]').click();
  const about = page.getByRole('link', { name: 'Abrir formulário de feedback', exact: true });
  await expect(about).toHaveAttribute('href', '/feedback?from=about');
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await about.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(page.getByRole('link', { name: 'Aviso de privacidade do feedback' }))
    .toHaveAttribute('href', '/feedback-privacy#pt-BR');
  await fillReport(page, 'suggestion');
  await expect(page.locator('#feedback-surface')).toHaveValue('about');
  expect(requests.some(url => url.includes('/api/') || url.startsWith(authOrigin) || url.includes('/turnstile/'))).toBe(false);
});

test('visitor verifies by choice, recovers from expiry and receives a private receipt at 320 px', async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let visitors = 0;
  let deliveries = 0;
  let renders = 0;
  const providerRequests: string[] = [];
  page.on('request', request => {
    if (request.url().startsWith(authOrigin) || request.url().includes('/turnstile/')) providerRequests.push(request.url());
  });
  await page.route(/\/api\/feedback\/status(?:\?|$)/, route => route.fulfill({
    json: { contact_enabled: false, transfer_version: 'feedback-transfer-v2', adult_declaration_required: false },
  }));
  await page.route('https://challenges.cloudflare.com/turnstile/**', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.turnstile = {
      render(el, opts) {
        if (opts.size !== 'compact') throw new Error('Compact widget required');
        (window.feedbackRenders ??= 0);
        window.feedbackRenders++;
        if (window.feedbackRenders === 1) opts['expired-callback']();
        else opts.callback('feedback-challenge');
        return 'widget';
      },
      remove() {},
    };`,
  }));
  await page.route(authOrigin + '/auth/v1/**', route => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: authCors });
    if (new URL(route.request().url()).pathname.endsWith('/signup')) {
      visitors += 1;
      expect(route.request().postDataJSON().gotrue_meta_security.captcha_token).toBe('feedback-challenge');
      return route.fulfill({ headers: authCors, json: {
        access_token: 'feedback-test-access', refresh_token: 'feedback-refresh', expires_in: 3600, token_type: 'bearer',
        user: { id: 'feedback-visitor', aud: 'authenticated', role: 'authenticated', is_anonymous: true, app_metadata: {}, user_metadata: {} },
      } });
    }
    return route.abort();
  });
  await page.route(origin + '/api/feedback', route => {
    ++deliveries;
    expect(route.request().headers().authorization).toBe('Bearer feedback-test-access');
    expect(route.request().postDataJSON()).toMatchObject({
      category: 'bug', title: 'Synthetic report', locale: 'pt-BR', surface: 'portal',
      transfer_version: 'feedback-transfer-v2', transfer_consent: true,
    });
    expect(route.request().postDataJSON()).not.toHaveProperty('adult_declared');
    return route.fulfill({ status: 201, json: { receipt_id: receipt } });
  });
  await page.goto(origin + '/feedback?from=portal');
  const send = page.getByRole('button', { name: 'Enviar relato', exact: true });
  await send.click();
  await expect(page.locator('#feedback-category input[value="bug"]')).toBeFocused();
  expect(visitors).toBe(0);
  await fillReport(page);
  await expect(page.getByRole('status')).toBeEmpty();
  await page.screenshot({ path: info.outputPath('feedback-320x568.png'), fullPage: true });
  await send.click();
  const consent = page.getByRole('checkbox', { name: /Consinto especificamente/ });
  await expect(consent).toBeFocused();
  await expect(consent).not.toBeChecked();
  await expect(page.locator('#feedback-adult-declared')).toBeHidden();
  await page.screenshot({ path: info.outputPath('feedback-transfer-320x568.png'), fullPage: true });
  await send.click();
  await expect(consent).toBeFocused();
  expect(providerRequests).toHaveLength(0);
  expect(visitors).toBe(0);
  expect(deliveries).toBe(0);
  await consent.press('Space');
  await send.click();
  await expect(page.getByRole('status')).toContainText('A verificação expirou.');
  expect(visitors).toBe(0);
  await page.getByRole('button', { name: 'Tentar verificar novamente' }).click();
  const verify = page.getByRole('button', { name: 'Verificar e enviar' });
  await expect(verify).toBeEnabled();
  renders = await page.evaluate(() => (window as typeof window & { feedbackRenders: number }).feedbackRenders);
  expect(renders).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await verify.click();
  await expect(page.getByRole('status')).toContainText(receipt);
  await expect(page.locator('#feedback-title')).toHaveValue('');
  await expect(page.getByRole('status')).toBeFocused();
  await expect(page.locator('#feedback-altar')).toHaveAttribute('data-tone', 'confirmed');
  await page.getByRole('button', { name: 'Enviar outro relato' }).click();
  await expect(page.locator('#feedback-category input[value="bug"]')).toBeFocused();
  expect(visitors).toBe(1);
  expect(deliveries).toBe(1);
});

test('lost response, rate limit and retry reuse the same report and receipt', async ({ page }) => {
  await seedAccount(page);
  await page.route(/\/api\/feedback\/status(?:\?|$)/, route => route.fulfill({
    json: { contact_enabled: false, transfer_version: 'feedback-transfer-v2', adult_declaration_required: false },
  }));
  const bodies: unknown[] = [];
  await page.route(origin + '/api/feedback', route => {
    bodies.push(route.request().postDataJSON());
    if (bodies.length === 1) return route.abort('failed');
    if (bodies.length === 2) return route.fulfill({ status: 429, headers: { 'Retry-After': '12' }, json: {} });
    return route.fulfill({ status: 200, json: { receipt_id: receipt } });
  });
  await page.goto(origin + '/feedback');
  await fillReport(page, 'opinion');
  const send = page.getByRole('button', { name: 'Send report' });
  await send.click();
  await page.getByRole('checkbox', { name: /^I specifically consent/ }).check();
  await send.click();
  await expect(page.getByRole('status')).toContainText('Delivery could not be verified.');
  await expect(page.locator('#feedback-title')).toBeDisabled();
  const retry = page.getByRole('button', { name: 'Retry sending' });
  await retry.click();
  await expect(page.getByRole('status')).toContainText('Wait at least 12 s before trying again.');
  await retry.click();
  await expect(page.getByRole('status')).toContainText(receipt);
  expect(bodies).toHaveLength(3);
  expect(bodies[1]).toEqual(bodies[0]);
  expect(bodies[2]).toEqual(bodies[0]);
});

test('closed intake never starts visitor verification or submits a body', async ({ page }) => {
  await page.route(/\/api\/feedback\/status(?:\?|$)/, route => route.fulfill({ status: 404, json: {} }));
  const requests: string[] = [];
  page.on('request', request => requests.push(request.url()));
  await page.addInitScript(() => localStorage.setItem('arcane_poker_locale', 'es-419'));
  await page.goto(origin + '/feedback');
  await expect(page.getByRole('link', { name: 'Aviso de privacidad de los comentarios' }))
    .toHaveAttribute('href', '/feedback-privacy#es-419');
  await fillReport(page, 'suggestion');
  await page.getByRole('button', { name: 'Enviar reporte' }).click();
  await expect(page.getByRole('status')).toContainText('La recepción de comentarios está cerrada en este momento.');
  await expect(page.locator('#feedback-altar')).toHaveAttribute('data-tone', 'unavailable');
  await expect(page.locator('#feedback-title')).toHaveValue('Synthetic report');
  expect(requests.some(url => url === origin + '/api/feedback' || url.startsWith(authOrigin) || url.includes('/turnstile/'))).toBe(false);
});

test('a lost response cannot be replayed by a different account', async ({ page }) => {
  await seedAccount(page);
  const attempts: Array<{ authorization: string; id: string }> = [];
  await page.route(origin + '/api/feedback', route => {
    attempts.push({ authorization: route.request().headers().authorization, id: route.request().postDataJSON().submission_id });
    if (attempts.length === 1) return route.abort('failed');
    return route.fulfill({ status: 201, json: { receipt_id: receipt } });
  });
  await page.goto(origin + '/feedback');
  await fillReport(page);
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByRole('status')).toContainText('Delivery could not be verified.');
  await page.evaluate(() => {
    const changed = JSON.parse(localStorage.getItem('arcane-web-account')!);
    changed.user.id = 'owner-two';
    changed.access_token = 'owner-two-token';
    localStorage.setItem('arcane-web-account', JSON.stringify(changed));
  });
  await page.getByRole('button', { name: 'Retry sending' }).click();
  await expect(page.getByRole('status')).toContainText('The session changed and the previous submission may have been received.');
  expect(attempts).toHaveLength(1);
  await page.getByRole('button', { name: 'Unlock draft for a new report' }).click();
  await expect(page.getByRole('status')).toContainText('The previous submission may have been received.');
  await expect(page.locator('#feedback-title')).toBeFocused();
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByRole('status')).toContainText(receipt);
  expect(attempts.map(attempt => attempt.authorization)).toEqual(['Bearer owner-one-token', 'Bearer owner-two-token']);
  expect(attempts[0].id).not.toBe(attempts[1].id);
});

test('the altar supports native radio navigation, optional details and byte validation', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('arcane_poker_locale', 'en');
    localStorage.setItem('arcane_poker_web_reduced_motion', '1');
  });
  for (const [width, height] of [[1366, 820], [1024, 768], [390, 844], [320, 568]]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/feedback');
    const bug = page.getByRole('radio', { name: 'Bug', exact: true });
    await expect(bug).toBeEnabled();
    await bug.focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('radio', { name: 'Suggestion' })).toBeChecked();
    await expect(page.locator('#feedback-altar')).toHaveAttribute('data-tone', 'suggestion');
    const optional = page.getByRole('button', { name: 'Optional details' });
    await expect(optional).toHaveAttribute('aria-expanded', 'false');
    await optional.click();
    await page.getByLabel('Area of the game').selectOption('duel');
    await optional.click();
    await expect(optional).toHaveText(/Optional details\s*Duel/);
    await expect(page.locator('#feedback-contact')).toBeHidden();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await expect(page.locator('body')).toHaveClass(/speed-reduced/);
  }
  await page.getByLabel('Title', { exact: true }).fill('Synthetic report');
  await page.getByLabel('Message', { exact: true }).fill('界'.repeat(1334));
  await expect(page.locator('#feedback-message-count')).toHaveClass(/is-over/);
  await page.getByRole('button', { name: 'Send report' }).click();
  await expect(page.getByLabel('Message', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Message', { exact: true })).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('status')).toContainText('Review');
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('the open page keeps the same report through a rollback and asks for the legacy declaration explicitly', async ({ page }) => {
  await seedAccount(page);
  let legacy = false;
  let received = 0;
  const bodies: Array<Record<string, unknown>> = [];
  await page.route(/\/api\/feedback\/status(?:\?|$)/, route => {
    expect(new URL(route.request().url()).searchParams.get('capabilities')).toBe('1');
    return route.fulfill({ json: {
      contact_enabled: false, transfer_version: 'feedback-transfer-v2',
      ...(!legacy && { adult_declaration_required: false }),
    } });
  });
  await page.route(origin + '/api/feedback', route => {
    const body = route.request().postDataJSON();
    bodies.push(body);
    if (legacy && body.adult_declared !== true) {
      return route.fulfill({ status: 422, json: { message_params: { field: 'transfer_consent' } } });
    }
    if (!received++) {
      legacy = true;
      return route.abort('failed');
    }
    return route.fulfill({ status: 200, json: { receipt_id: receipt } });
  });

  await page.goto(origin + '/feedback');
  await fillReport(page);
  const send = page.getByRole('button', { name: 'Send report' });
  const consent = page.locator('#feedback-transfer-consent');
  const adult = page.getByRole('checkbox', { name: 'I declare that I am at least 18 years old.' });
  await send.click();
  await consent.check();
  await send.click();
  await expect(page.getByRole('status')).toContainText('Delivery could not be verified.');
  const retry = page.getByRole('button', { name: 'Retry sending' });
  const rejected = page.waitForResponse(response => response.url() === origin + '/api/feedback' && response.status() === 422);
  await retry.click();
  await rejected;
  await expect(retry).toHaveAttribute('aria-disabled', 'false');
  await retry.click();
  await expect(adult).toBeFocused();
  await expect(adult).not.toBeChecked();
  await expect(consent).toBeChecked();
  await expect(page.locator('#feedback-title')).toHaveValue('Synthetic report');
  await retry.click();
  await expect(adult).toBeFocused();
  expect(bodies).toHaveLength(2);
  await adult.check();
  await retry.click();
  await expect(page.getByRole('status')).toContainText(receipt);
  expect(bodies[1]).toEqual(bodies[0]);
  expect(bodies[2]).toEqual({ ...bodies[0], adult_declared: true });
});

test('a legacy API only receives a new report after both decisions are confirmed', async ({ page }) => {
  await seedAccount(page);
  let statusReads = 0;
  await page.route(/\/api\/feedback\/status(?:\?|$)/, route => {
    statusReads += 1;
    return route.fulfill({ json: { contact_enabled: false, transfer_version: 'feedback-transfer-v2' } });
  });
  const bodies: unknown[] = [];
  await page.route(origin + '/api/feedback', route => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 201, json: { receipt_id: receipt } });
  });
  await page.goto(origin + '/feedback');
  await fillReport(page);
  const send = page.getByRole('button', { name: 'Send report' });
  await send.click();
  const consent = page.locator('#feedback-transfer-consent');
  const adult = page.locator('#feedback-adult-declared');
  await expect(consent).toBeFocused();
  await expect(adult).not.toBeChecked();
  await consent.check();
  await send.click();
  await expect(adult).toBeFocused();
  expect(bodies).toHaveLength(0);
  expect(statusReads).toBe(1);
  await adult.check();
  await send.click();
  await expect(page.getByRole('status')).toContainText(receipt);
  expect(bodies).toEqual([expect.objectContaining({
    transfer_version: 'feedback-transfer-v2', transfer_consent: true, adult_declared: true,
  })]);
});
