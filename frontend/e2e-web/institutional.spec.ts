import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';

const origin = 'https://arcane-source-ci.pages.dev';
const dist = process.env.ARCANE_E2E_WEB_DIST;
const evidence = process.env.ARCANE_C3_INSTITUTION_CAPTURES;
const licenses = {
  'PolyForm-Noncommercial-1.0.0.txt': 'ffcca38841adb694b6f380647e15f17c446a4d1656fed51a1e2041d064c94cc8',
  'NOTICE.txt': 'facaddf53f695dc41dc21d2e8631a3fa3cb8d7a649b4808fb812dd9477328d20',
  'MIT.txt': 'a3158d1f44861a7c243cc33e840e2207c54f7a943db75c1ccd23c3bd1c39aaa6',
  'THIRD_PARTY_NOTICES.txt': '46a31f9d1897e500bcf69a2d957ef61f245c010ef389e133cddcb84257720398',
  'third-party-audio.md': 'db67c2f012191f54e387ce4bcc4a1ffb09e8787be0a49984ed5743a3ac7dce1f',
  'AUDIO_PROVENANCE_MANIFEST.json': 'e09f98a932d58a49a96a9f196f43c55471c68c90cb3b5943176e2bd654524043',
};
const direct = new Map([
  ['/', 'index.html'], ['/about', 'about.html'], ['/credits', 'credits.html'],
  ['/feedback', 'feedback.html'], ['/feedback-privacy', 'feedback-privacy.html'],
  ['/terms', 'terms.html'], ['/privacy', 'privacy.html'],
  ['/licenses', 'licenses/index.html'], ['/licenses/', 'licenses/index.html'],
]);

async function serveArtifact(context: BrowserContext, seen = new Set<string>()) {
  if (!dist) throw new Error('Build the web profile and set ARCANE_E2E_WEB_DIST.');
  await context.route('**/*', route => route.abort('blockedbyclient'));
  await context.route(origin + '/**', route => {
    const { pathname } = new URL(route.request().url());
    seen.add(pathname);
    if (pathname.startsWith('/api/')) return route.abort('blockedbyclient');
    return route.fulfill({ path: path.join(dist, direct.get(pathname) ?? pathname.slice(1)) });
  });
}

async function capture(page: Page, label: string) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(evidence, label + '.png') });
}

test('each web entry uses the same content-addressed approved favicons', async ({ page, context }) => {
  await serveArtifact(context);
  const files = ['favicon.svg', ...[16, 32, 48, 64].map(n => `favicon-${n}x${n}.png`),
    'favicon.ico', 'apple-touch-icon.png'];
  const expected = await Promise.all(files.map(async file => {
    const bytes = await readFile(path.join(dist!, file));
    const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
    const { name, ext } = path.parse(file);
    return { bytes, href: `/assets/${name}.${hash}${ext}` };
  }));
  for (const pathname of ['/', '/about', '/credits', '/licenses/', '/feedback', '/feedback-privacy', '/terms', '/privacy']) {
    await page.goto(origin + pathname);
    const urls = await page.locator('head link[rel="icon"], head link[rel="apple-touch-icon"]')
      .evaluateAll(links => links.map(link => link.getAttribute('href')));
    expect(urls).toEqual(expected.map(icon => icon.href));
    await expect(page.locator('link[rel="icon"][sizes="64x64"]')).toHaveAttribute('href', expected[4].href);
  }
  for (const { href, bytes } of expected) {
    const downloaded = await page.evaluate(async href => {
      const response = await fetch(href);
      const payload = await response.arrayBuffer();
      const digest = await crypto.subtle.digest('SHA-256', payload);
      return {
        status: response.status,
        sha256: Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join(''),
      };
    }, href);
    expect(downloaded).toEqual({ status: 200, sha256: createHash('sha256').update(bytes).digest('hex') });
  }
  expect(createHash('sha256').update(expected[4].bytes).digest('hex'))
    .toBe('72d1d9de07bea30f41f5f840f109899e405e069967c5590487f5110dc60f61dc');
  const headers = await readFile(path.join(dist!, '_headers'), 'utf8');
  expect(headers).toContain('/assets/*\n  Cache-Control: public, max-age=31536000, immutable');
  for (const file of files) expect(headers).toContain(`/${file}\n  Cache-Control: no-cache`);
});

test('feedback privacy has a direct notice in each locale with JavaScript disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 568 } });
  try {
    await serveArtifact(context);
    const page = await context.newPage();
    await page.goto(origin + '/feedback-privacy');
    await expect(page.locator('meta[name="arcane-document-version"]')).toHaveAttribute('content', /^[a-f0-9]{64}$/);
    await expect(page.locator('meta[name="arcane-transfer-consent-version"]')).toHaveAttribute('content', 'feedback-transfer-v2');
    const notices = [
      ['pt-BR', 'Português (Brasil)', 'Privacidade do feedback'],
      ['en', 'English', 'Feedback privacy'],
      ['es-419', 'Español (Latinoamérica)', 'Privacidad de los comentarios'],
    ];
    for (const [locale, language, heading] of notices) {
      const languageLink = page.getByRole('link', { name: language, exact: true });
      await languageLink.focus();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(origin + '/feedback-privacy#' + locale);
      const notice = page.locator(`section[lang="${locale}"]`);
      await expect(notice.getByRole('heading', { name: heading })).toBeInViewport();
      await expect(notice).toContainText('180');
      await expect(notice).toContainText('Cloudflare');
      await expect(notice).toContainText(/Virg[ií]nia|Virginia/);
      await expect(notice).toContainText(/Singapura|Singapore|Singapur/);
      await expect(notice.getByRole('link', { name: 'arcanepoker.contact@gmail.com' }))
        .toHaveAttribute('href', 'mailto:arcanepoker.contact@gmail.com');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  } finally {
    await context.close();
  }
});

test('About uses the institutional destination with and without JavaScript', async ({ browser }) => {
  for (const javaScriptEnabled of [true, false]) {
    for (const locale of ['pt-BR', 'en', 'es-419']) {
      const about = await browser.newContext({ locale, javaScriptEnabled });
      try {
        await serveArtifact(about);
        const page = await about.newPage();
        await page.goto(origin + '/about#c22-feedback');
        if (javaScriptEnabled) await expect(page.locator('html')).toHaveAttribute('lang', locale);
        const link = page.locator('a[href^="mailto:"]');
        await expect(link).toHaveCount(1);
        await expect(link).toBeVisible();
        await expect(link).toHaveAttribute('href', 'mailto:arcanepoker.contact@gmail.com');
      } finally {
        await about.close();
      }
    }
  }
});

test('C2.2 institutional surfaces open independently and honor responsive and reduced-motion contracts', async ({ page, context }) => {
  const seen = new Set<string>();
  await serveArtifact(context, seen);
  await context.addInitScript(() => localStorage.setItem('arcane_poker_locale', 'pt-BR'));
  for (const [width, height] of [[1366, 820], [320, 568]]) {
    await page.setViewportSize({ width, height });
    for (const [surface, url] of [['about', '/about'], ['credits', '/credits'], ['licenses', '/licenses/']]) {
      await page.goto(origin + url);
      const desk = page.locator(`.c22-desk[data-c22-surface="${surface}"]`);
      await expect(desk).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
      await expect(desk.locator('.c22-nav [aria-current="page"]')).toHaveCount(1);
      await expect(page.locator('link[rel="icon"][type="image/svg+xml"]'))
        .toHaveAttribute('href', /^\/assets\/favicon\.[a-f0-9]{16}\.svg$/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      expect(await desk.evaluate(root => root.getAnimations({ subtree: true }).length)).toBe(0);
      const vessel = (await desk.locator('.c22-codex-vessel').boundingBox())!;
      expect(vessel.width).toBe(Math.min(1080, width - 16));
      if (surface === 'about') {
        await expect(desk.locator('.c22-felt-ribbon + #c22-how')).toBeVisible();
        await expect(desk.locator('.c22-pillar-medallion img')).toHaveCount(3);
        await expect(desk.getByRole('link', { name: 'Abrir formulário de feedback' })).toHaveAttribute('href', '/feedback?from=about');
        await expect(desk.getByRole('link', { name: 'Aviso de privacidade do feedback' }))
          .toHaveAttribute('href', '/feedback-privacy#pt-BR');
      } else if (surface === 'credits') {
        await expect(desk.locator('#audio-cc0 .c22-audio-row')).toHaveCount(19);
        await expect(desk.locator('#fontes .c22-font-plate')).toHaveCount(7);
        await expect(desk.locator('#bibliotecas .c22-lib-row')).toHaveCount(9);
      } else {
        await expect(desk.locator('#c22-lic-a-catalog [role="tab"]')).toHaveCount(6);
        await expect(desk.locator('.c22-catalog-plate.is-selected')).toHaveCSS('background-color', 'rgb(15, 58, 48)');
        await expect(desk.locator('#c22-lic-a-stage pre')).toContainText('PolyForm');
      }
      await capture(page, `${surface}-${width}x${height}`);
    }
  }
  expect([...seen].filter(name => name.startsWith('/api/'))).toEqual([]);
});

test('the contextual reader supports direct anchors, keyboard selection and browser history', async ({ page, context }) => {
  await serveArtifact(context);
  await page.goto(origin + '/licenses/#bibliotecas');
  const catalog = page.locator('#c22-lic-a-catalog');
  const target = catalog.locator('#license-tab-bibliotecas');
  await expect(target).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.c22-manuscript-pre')).toContainText('intl-messageformat');
  await target.focus();
  await page.keyboard.press('ArrowRight');
  await expect(catalog.locator('#license-tab-fontes')).toBeFocused();
  await expect(page).toHaveURL(/#fontes$/);
  await expect(page.locator('.c22-manuscript-pre')).toContainText('SIL OPEN FONT LICENSE');
  await page.getByRole('tab', { name: 'Inter', exact: true }).click();
  await expect(page.locator('.c22-manuscript-pre')).toContainText('Inter Project Authors');
  await page.goBack();
  await expect(target).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.c22-manuscript-pre')).toContainText('intl-messageformat');
  await page.goForward();
  await expect(page.getByRole('tab', { name: 'Inter', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('.c22-manuscript-pre')).toContainText('Inter Project Authors');
});

test.describe('direct legal access with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });
  test('licenses and every original are accessible from the static HTML catalog', async ({ page, context }) => {
    await serveArtifact(context);
    await page.goto(origin + '/licenses/');
    const urls = await page.locator('main a[href^="/licenses/"]').evaluateAll(links =>
      links.map(link => (link as HTMLAnchorElement).href),
    );
    expect(urls).toHaveLength(17);
    for (const [filename, sha] of Object.entries(licenses)) {
      const url = origin + '/licenses/' + filename;
      expect(urls).toContain(url);
      const response = await page.goto(url);
      expect(response?.status()).toBe(200);
      expect(createHash('sha256').update(await response!.body()).digest('hex')).toBe(sha);
    }
    await page.goto(origin + '/credits');
    await expect(page.getByRole('link', { name: 'Music and sound credits' })).toBeVisible();
    await page.goto(origin + '/about');
    await expect(page.getByRole('link', { name: 'All licenses' })).toHaveAttribute('href', '/licenses/');
  });
});

test('the adult declaration and Terms precede game and Auth and remain accepted on reload', async ({ page, context }) => {
  const seen = new Set<string>();
  await serveArtifact(context, seen);
  const authRequests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('.supabase.co')) authRequests.push(request.url());
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(origin);
  await expect(page.getByRole('heading', { name: 'Antes de jogar' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Termos de Uso' })).toHaveAttribute('href', '/terms#pt-BR');
  await expect(page.getByRole('link', { name: 'Política de Privacidade' })).toHaveAttribute('href', '/privacy#pt-BR');
  expect([...seen].filter(url => url.startsWith('/api/'))).toHaveLength(0);
  expect(authRequests).toHaveLength(0);
  const declare = page.getByRole('checkbox', { name: 'Declaro ter 18 anos ou mais.' });
  const acceptPt = page.getByRole('button', { name: 'Aceitar os Termos e jogar' });
  await expect(declare).not.toBeChecked();
  await expect(acceptPt).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('arcane-terms-acceptance'))).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await capture(page, 'institutional-acceptance-pt-320');
  await page.getByLabel('Idioma').selectOption('es-419');
  await expect(page.getByRole('heading', { name: 'Antes de jugar' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Declaro que tengo 18 años o más.' })).not.toBeChecked();
  await page.getByLabel('Idioma').selectOption('en');
  const adult = page.getByRole('checkbox', { name: 'I declare that I am 18 or older.' });
  const rating = page.getByRole('link', { name: 'Brazilian demo self-rating: ages 10 and up' });
  await expect(rating).toBeVisible();
  await expect(rating).toHaveAttribute('href', '/terms#rating-en');
  const symbol = rating.getByRole('img');
  await expect(symbol).toHaveJSProperty('complete', true);
  expect(await symbol.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  expect((await symbol.boundingBox())?.height).toBe(70);
  const accept = page.getByRole('button', { name: 'Accept the Terms and play' });
  await adult.focus();
  await page.keyboard.press('Space');
  await expect(accept).toBeEnabled();
  await page.keyboard.press('Space');
  await expect(accept).toBeDisabled();
  await page.keyboard.press('Space');
  await expect(adult).toBeChecked();
  expect([...seen].filter(url => url.startsWith('/api/'))).toHaveLength(0);
  expect(authRequests).toHaveLength(0);
  expect(await page.evaluate(() => localStorage.getItem('arcane-terms-acceptance'))).toBeNull();
  await accept.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#institutional-title')).toHaveCount(0);
  const record = await page.evaluate(() => JSON.parse(localStorage.getItem('arcane-terms-acceptance')!));
  expect(record).toEqual({ version: expect.stringMatching(/^[a-f0-9]{64}$/), acceptedAt: expect.any(String) });
  await page.reload();
  await expect(page.locator('#institutional-title')).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('arcane-terms-acceptance', '{"version":"superseded"}'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Before you play' })).toBeVisible();
  await expect(adult).not.toBeChecked();
  await expect(accept).toBeDisabled();
});

test('institutional texts have all three versions and direct links without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 320, height: 568 } });
  try {
    await serveArtifact(context);
    const page = await context.newPage();
    await page.goto(origin);
    await expect(page.getByRole('link', { name: /Termos de Uso/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /Autoclassificação da demonstração: 10 anos/ }))
      .toHaveAttribute('href', '/terms#rating-pt-BR');
    for (const document of ['terms', 'privacy']) {
      for (const locale of ['pt-BR', 'en', 'es-419']) {
        await page.goto(`${origin}/${document}#${locale}`);
        const section = page.locator(`section[lang="${locale}"]`);
        await expect(section.getByRole('heading', { level: 2 })).toBeVisible();
        await expect(section).toContainText('Gyliardson Keitison');
        if (document === 'terms') {
          await expect(section).toContainText('18');
          await expect(section.locator('[id="rating-' + locale + '"]')).toBeVisible();
          await expect(section.locator('a[href="/privacy#' + locale + '"]').first()).toBeVisible();
        }
        await expect(section.locator('a[href="mailto:arcanepoker.contact@gmail.com"]')).toBeVisible();
        await expect(page.locator('meta[name="arcane-document-version"]')).toHaveAttribute('content', /^[a-f0-9]{64}$/);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      }
    }
  } finally {
    await context.close();
  }
});
