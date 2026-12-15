import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { acceptTerms } from './accept-terms';
import { chooseOption } from '../e2e/choice-control';

const origin = 'https://arcane-source-ci.pages.dev';
const apiOrigin = process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015';
const storageKey = 'arcane_poker_locale';

test.beforeEach(async ({ page, request }) => {
  const dist = process.env.ARCANE_E2E_WEB_DIST;
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  const response = await request.get(apiOrigin + '/api/bootstrap');
  expect(response.ok()).toBe(true);
  const bootstrap = await response.json();
  await page.route('**/*', route => route.abort('blockedbyclient'));
  await page.route(origin + '/**', route => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/api/bootstrap') {
      return route.fulfill({ json: { ...bootstrap, local_tools: false, account: 'none' } });
    }
    return route.fulfill({ path: path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1)) });
  });
});

for (const [languages, primary, expected, heading] of [
  [['ja-JP', 'es-MX', 'pt-PT'], 'pt-PT', 'es-419', 'Privacidad y progreso'],
  [['pt-PT', 'en-ZA'], 'en-ZA', 'pt-BR', 'Privacidade e progresso'],
  [['en-GB', 'es-AR'], 'es-AR', 'en', 'Privacy and progress'],
  [undefined, 'es-ES', 'es-419', 'Privacidad y progreso'],
  [['', 'invalid_tag'], 'pt-AO', 'pt-BR', 'Privacidade e progresso'],
  [['ja-JP', 'fr-FR'], 'ja-JP', 'en', 'Privacy and progress'],
] as const) {
  test(`negotiates ${JSON.stringify(languages)} / ${primary} as ${expected} in Game and About`, async ({ page }) => {
    await page.addInitScript(({ languages, primary }) => {
      Object.defineProperties(navigator, {
        languages: { value: languages },
        language: { value: primary },
      });
    }, { languages, primary });
    await page.goto(origin);
    await acceptTerms(page);
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', expected);
    await page.goto(origin + '/about.html');
    await expect(page.locator('html')).toHaveAttribute('lang', expected);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
  });
}

test('preserves explicit preference across Account and About and renegotiates on Automatic', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'languages', { value: ['pt-PT', 'en-GB'] });
  });
  await page.goto(origin);
  await acceptTerms(page);
  await page.getByTestId('btn-open-settings').click();
  const language = page.getByTestId('settings-language');
  await chooseOption(page, language, 'es-419');
  await expect(page).toHaveTitle('Arcane Poker — Grimorio de Duelos');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Cuenta', exact: true }).click();
  const account = page.getByRole('dialog', { name: 'Cuenta' });
  await expect(account).toBeVisible();
  await account.getByRole('tab', { name: 'Beta, privacidad y comentarios' }).click();
  await account.locator('a[href="/about.html"]').click();
  await expect(page.getByRole('heading', { name: 'Privacidad y progreso' })).toBeVisible();
  await page.getByRole('link', { name: /Portal del Velo/i }).click();
  await page.getByTestId('btn-open-settings').click();
  await expect(language).toHaveAttribute('data-choice-value', 'es-419');
  await chooseOption(page, language, 'auto');
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(language).toHaveAttribute('data-choice-value', 'auto');
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe('auto');
  await page.goto(origin + '/about.html');
  await expect(page.getByRole('heading', { name: 'Privacidade e progresso' })).toBeVisible();
});

for (const blocked of ['local', 'both'] as const) {
  test(`keeps the choice usable when ${blocked} locale storage is denied`, async ({ page }) => {
    await page.addInitScript(({ blocked, storageKey }) => {
      const getItem = Storage.prototype.getItem;
      const setItem = Storage.prototype.setItem;
      Storage.prototype.getItem = function (key) {
        if (key === storageKey && (blocked === 'both' || this === localStorage)) {
          throw new DOMException('Blocked test storage', 'SecurityError');
        }
        return getItem.call(this, key);
      };
      Storage.prototype.setItem = function (key, value) {
        if (key === storageKey && (blocked === 'both' || this === localStorage)) {
          throw new DOMException('Blocked test storage', 'SecurityError');
        }
        return setItem.call(this, key, value);
      };
    }, { blocked, storageKey });
    await page.goto(origin);
    await acceptTerms(page);
    const settings = page.getByTestId('btn-open-settings');
    await settings.click();
    const language = page.getByTestId('settings-language');
    await chooseOption(page, language, 'es-419');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-419');
    await page.keyboard.press('Escape');
    await settings.click();
    await expect(language).toHaveAttribute('data-choice-value', 'es-419');
    await page.goto(origin + '/about.html');
    await expect(page.locator('html')).toHaveAttribute('lang', blocked === 'local' ? 'es-419' : 'pt-BR');
  });
}

test('falls back to English from failed Game and About catalogs and restores the saved preference', async ({ page }) => {
  const spanishGame = /\/assets\/es-419-[^/]+\.js$/;
  await page.route(spanishGame, route => route.abort('failed'));
  await page.addInitScript(() => { Object.defineProperty(navigator, 'languages', { value: ['en-US'] }); });
  await page.goto(origin);
  await acceptTerms(page);
  await page.getByTestId('btn-open-settings').click();
  const language = page.getByTestId('settings-language');
  await chooseOption(page, language, 'es-419');
  await expect(page.getByRole('alert')).toContainText('English is active.');
  await expect(language).toHaveAttribute('data-choice-value', 'es-419');
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe('es-419');
  await page.reload();
  await expect(page.getByTestId('btn-play-grimoire')).toContainText('Independent Duel');
  await page.getByTestId('btn-open-settings').click();
  await expect(page.getByRole('alert')).toContainText('English is active.');

  const html = await readFile(path.join(process.env.ARCANE_E2E_WEB_DIST!, 'about.html'), 'utf8');
  const aboutEntry = html.match(/<script[^>]+src="(\/assets\/about-[^"]+\.js)"/)?.[1];
  expect(aboutEntry).toBeTruthy();
  const aboutChunk = (url: URL) => /^\/assets\/about-[^/]+\.js$/.test(url.pathname) && url.pathname !== aboutEntry;
  await page.route(aboutChunk, route => route.abort('failed'));
  const failedAbout = page.waitForEvent('requestfailed', request => aboutChunk(new URL(request.url())));
  await page.goto(origin + '/about.html');
  await failedAbout;
  await expect(page.getByRole('heading', { name: 'Privacy and progress' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe('es-419');
  await page.unroute(spanishGame);
  await page.unroute(aboutChunk);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Privacidad y progreso' })).toBeVisible();
  await page.goto(origin);
  await expect(page.getByTestId('btn-play-grimoire')).toContainText(/Duelo independiente/i);
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-419');
});

test('Portuguese startup avoids the full English game catalog, with a recovery path if both catalogs fail', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('arcane_poker_locale', 'pt-BR'));
  const englishGame = /\/assets\/en-[^/]+\.js$/;
  const portugueseGame = /\/assets\/pt-BR-[^/]+\.js$/;
  let englishRequests = 0;
  await page.route(englishGame, route => {
    englishRequests += 1;
    return route.abort('failed');
  });
  await page.goto(origin);
  await acceptTerms(page);
  await expect(page.getByTestId('btn-play-grimoire')).toContainText('Duelo Independente');
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  expect(englishRequests).toBe(0);
  await page.route(portugueseGame, route => route.abort('failed'));
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('Could not load the game language.');
  expect(englishRequests).toBe(1);
  expect(await page.evaluate(key => localStorage.getItem(key), storageKey)).toBe('pt-BR');
  await page.unroute(englishGame);
  await page.unroute(portugueseGame);
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByTestId('btn-play-grimoire')).toContainText('Duelo Independente');
});
