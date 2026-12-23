import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import type { JourneySessionPayloadDTO } from '../src/types/game';

const evidence = process.env.ARCANE_C4_PLAYTEST_EVIDENCE;
const releases = [
  ['pt-BR', 'Regra 2+3', 'Sua melhor mão usa exatamente 2 cartas suas e 3 da mesa. Uma carta da sua mão fica de fora.'],
  ['en', '2+3 rule', 'Your best hand uses exactly two of your cards and three community cards. One of your cards is left out.'],
  ['es-419', 'Regla 2+3', 'Tu mejor mano usa exactamente dos de tus cartas y tres comunitarias. Una de tus cartas queda fuera.'],
] as const;

async function capture(page: Page, name: string, fullPage = false) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.screenshot({ path: path.join(evidence, name + '.png'), fullPage });
}

async function prepareLocale(page: Page, locale: string) {
  await page.addInitScript(lang => localStorage.setItem('arcane_poker_locale', lang), locale);
}

async function setMotion(request: APIRequestContext, reduce: boolean) {
  await expect(await request.post('/api/settings', { data: {
    animation_speed: reduce ? 'reduced' : 'normal', reduced_motion: reduce, muted: reduce,
  } })).toBeOK();
}

async function hiddenTextFragments(target: Locator) {
  return target.evaluateAll(nodes => nodes.flatMap(node => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const covered: string[] = [];
    for (let text = walker.nextNode(); text; text = walker.nextNode()) {
      if (!text.textContent?.trim()) continue;
      range.selectNodeContents(text);
      for (const line of range.getClientRects()) {
        if (line.width < 1 || line.height < 1) continue;
        const y = (line.top + line.bottom) / 2;
        for (const fraction of [0.08, 0.5, 0.92]) {
          const x = line.left + line.width * fraction;
          const hit = document.elementFromPoint(x, y);
          if (!node.contains(hit)) {
            covered.push(`"${text.textContent.trim()}" at ${Math.round(x)},${Math.round(y)} hit ${hit?.className || hit?.nodeName || 'outside viewport'}`);
            break;
          }
        }
      }
    }
    return covered;
  }));
}

async function finishFirstHand(page: Page, request: APIRequestContext) {
  await expect(await request.post('/api/grimoire/start', { data: {
    seed: 40, open_reproduction: true, opponent_policy_id: 'passive',
    p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
  } })).toBeOK();
  await page.goto('/?view=grimoire');
  const pass = page.getByTestId('btn-pass');
  for (let phase = 0; phase < 5; phase++) await pass.click();
  await expect(page.getByTestId('showdown-title')).toBeFocused();
  await page.evaluate(() => document.fonts.ready);
}

async function beginDraft(page: Page, request: APIRequestContext) {
  let response = await request.post('/api/journey/new', { data: { mode: 'expedition', seed: 73737 } });
  await expect(response).toBeOK();
  const initial = await response.json() as JourneySessionPayloadDTO;
  response = await request.post('/api/journey/starter/core', { data: {
    mode: 'expedition', core_id: initial.starter!.core_offers[0].core_id,
  } });
  await expect(response).toBeOK();
  const draft = await response.json() as JourneySessionPayloadDTO;
  await page.goto('/?view=expedition');
  await expect(page.getByTestId('journey-draft-screen')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return draft;
}

async function expectOwnedPower(request: APIRequestContext, powerId: string) {
  await expect.poll(async () => {
    const response = await request.get('/api/journey/session?mode=expedition');
    const result = await response.json() as JourneySessionPayloadDTO;
    return result.build?.power_collection;
  }).toContain(powerId);
}

test.beforeEach(async ({ request }) => {
  await setMotion(request, true);
});

test.afterEach(async ({ request }) => {
  await setMotion(request, false);
});

test('the public Codex explains contracts, services and loot with a keyboard-operable clasp', async ({ page }) => {
  const locales = [
    ['pt-BR', 'Contratos, preparo e espólio', 'Aceitar um contrato não custa Fragmentos.', 'Pular encerra a escolha'],
    ['en', 'Contracts, preparation and loot', 'Accepting a contract costs no Shards.', 'Skip closes the loot choice'],
    ['es-419', 'Contratos, preparación y botín', 'Aceptar un contrato no cuesta Fragmentos.', 'Omitir cierra la elección'],
  ] as const;
  for (const [locale, title, contract, skip] of locales) {
    await page.setViewportSize(locale === 'pt-BR' ? { width: 1366, height: 820 } : { width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(lang => localStorage.setItem('arcane_poker_locale', lang), locale);
    await page.reload();
    await page.getByTestId('btn-open-codex').click();
    await page.getByTestId('codex-modal').getByRole('tab').nth(1).click();
    const folio = page.getByTestId('codex-rules-folio');
    const clasp = folio.getByRole('button', { name: title });
    await expect(clasp).toHaveAttribute('aria-expanded', 'false');
    await expect(folio.getByText(contract, { exact: false })).toBeHidden();
    await clasp.focus();
    await clasp.press('Enter');
    await expect(clasp).toHaveAttribute('aria-expanded', 'true');
    await expect(folio.getByText(contract, { exact: false })).toBeVisible();
    await expect(folio.getByText(skip, { exact: false })).toBeVisible();
    await capture(page, `v080-codex-${locale}`);
    await clasp.press('Space');
    await expect(clasp).toHaveAttribute('aria-expanded', 'false');
  }
});

test.describe('PT-02 and PT-04 desktop and compact widths', () => {
  for (const [locale, rule, description] of releases) {
    test(`PT-02 shows the full 2+3 rule in the verdict scroll in ${locale}`, async ({ page, request }) => {
      await prepareLocale(page, locale);
      await finishFirstHand(page, request);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const verdict = page.getByTestId('showdown-overlay');
      const disclosure = verdict.getByRole('button', { name: rule, exact: true });
      const paragraph = verdict.getByText(description, { exact: true });
      const action = verdict.getByTestId('btn-next-hand');
      expect(await verdict.evaluate(node => node.matches('dialog:modal'))).toBe(true);

      for (const [width, height] of [[1366, 820], [1024, 768], [390, 844], [320, 568]]) {
        await page.setViewportSize({ width, height });
        await disclosure.click({ trial: true });
        await expect(paragraph).toBeHidden();
        await disclosure.press('Enter');
        await expect(paragraph).toBeVisible();
        await capture(page, `pt-02-${locale}-${width}`);
        expect(await hiddenTextFragments(paragraph)).toEqual([]);
        await expect(paragraph).toBeInViewport({ ratio: 1 });
        await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
        expect(await disclosure.getAttribute('aria-controls')).toBe(await paragraph.getAttribute('id'));
        await expect(disclosure).toBeFocused();
        await expect(verdict.getByRole('button', { name: rule, exact: true })).toBeFocused();
        expect(await verdict.ariaSnapshot()).toContain(description);
        const paragraphBottom = await paragraph.evaluate(node => node.getBoundingClientRect().bottom);
        const adaptationTop = await verdict.getByTestId('grimoire-adaptation-panel').evaluate(node => node.getBoundingClientRect().top);
        expect(paragraphBottom).toBeLessThanOrEqual(adaptationTop);
        await expect(verdict.getByTestId('showdown-community').locator('[data-used-by-me="true"]')).toHaveCount(3);
        await expect(verdict.getByTestId('showdown-community').locator('[data-used-by-rival="true"]')).toHaveCount(3);

        await page.keyboard.press('Tab');
        await expect(verdict.getByRole('radio').first()).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(paragraph).toBeHidden();
        await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
        await expect(disclosure).toBeFocused();
        await expect(verdict).toBeVisible();
        await page.keyboard.press('Space');
        await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
        await page.keyboard.press('Space');
        await expect(paragraph).toBeHidden();
        await expect.poll(() => verdict.evaluate(node => node.contains(document.activeElement))).toBe(true);
        await action.scrollIntoViewIfNeeded();
        await expect(action).toBeInViewport({ ratio: 1 });
        await action.click({ trial: true });
      }
      await page.keyboard.press('Escape');
      await expect(verdict).toBeVisible();
      await action.press('Enter');
      await expect(verdict).toHaveCount(0);
      await expect(page.getByTestId('game-table')).toBeFocused();
    });

    test(`PT-04 aligns equivalent fields without clipping draft rules in ${locale}`, async ({ page, request }) => {
      await prepareLocale(page, locale);
      const draft = await beginDraft(page, request);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      const cards = page.getByTestId('journey-draft-screen').getByRole('button').and(page.locator('[data-testid^="btn-pick-starter-power-"]'));
      await expect(cards).toHaveCount(draft.starter!.draft_offers.length);
      const fields = ['.role-badge', '.power-card-header', '.cost-crystal', '.power-meta-row', '.power-summary', '.power-rules-detail'];
      for (const [width, height] of [[1366, 820], [1101, 768], [1024, 768], [390, 844], [320, 568]]) {
        await page.setViewportSize({ width, height });
        await page.mouse.move(0, 0);
        const layouts = await cards.evaluateAll((nodes, selectors) => nodes.map(node => {
          const bounds = node.getBoundingClientRect();
          return {
            top: bounds.top,
            bottom: bounds.bottom,
            right: bounds.right,
            left: bounds.left,
            fields: selectors.map(selector => {
              const field = node.querySelector(selector);
              if (!field) throw new Error('Missing draft field ' + selector);
              const rect = field.getBoundingClientRect();
              return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right };
            }),
          };
        }), fields);
        if (width === 1366 || width === 390) await capture(page, `pt-04-${locale}-${width}`, true);
        expect(layouts[0].fields[5].bottom - layouts[0].fields[5].top).toBeGreaterThan(0);
        if (width > 1100) {
          for (const layout of layouts.slice(1)) {
            expect(layout.top).toBeCloseTo(layouts[0].top, 0);
            expect(layout.bottom).toBeCloseTo(layouts[0].bottom, 0);
            expect(layout.fields.map(field => field.top)).toEqual(layouts[0].fields.map(field => field.top));
          }
        } else {
          for (let index = 1; index < layouts.length; index++) {
            expect(layouts[index].top).toBeGreaterThan(layouts[index - 1].bottom);
          }
        }
        for (const [index, card] of (await cards.all()).entries()) {
          for (const field of fields) {
            const target = card.locator(field);
            await expect(target).not.toHaveText('');
            await target.scrollIntoViewIfNeeded();
            expect(await hiddenTextFragments(target), `${width}px, card ${index + 1}, ${field}`).toEqual([]);
          }
          const layout = layouts[index];
          expect(layout.left).toBeGreaterThanOrEqual(0);
          expect(layout.right).toBeLessThanOrEqual(width);
          for (const field of layout.fields) {
            expect(field.left).toBeGreaterThanOrEqual(layout.left);
            expect(field.right).toBeLessThanOrEqual(layout.right);
          }
        }
        const owned = page.getByTestId('journey-starter-owned');
        await owned.scrollIntoViewIfNeeded();
        const equippedNames = owned.locator('.dgd-slot-power');
        await expect(equippedNames).toHaveCount(draft.build!.power_collection.length);
        expect(await hiddenTextFragments(equippedNames)).toEqual([]);
      }
      const { power_id: chosen } = draft.starter!.draft_offers[0];
      await page.getByTestId('btn-pick-starter-power-' + chosen).press('Enter');
      await expectOwnedPower(request, chosen);
    });
  }
});

test.describe('PT-02 and PT-04 phone input', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('opens and closes the rule by touch without advancing the hand', async ({ page, request }) => {
    await prepareLocale(page, 'pt-BR');
    await finishFirstHand(page, request);
    const verdict = page.getByTestId('showdown-overlay');
    const disclosure = verdict.getByRole('button', { name: releases[0][1], exact: true });
    const paragraph = verdict.getByText(releases[0][2], { exact: true });
    await disclosure.tap();
    await expect(paragraph).toBeInViewport({ ratio: 1 });
    expect(await hiddenTextFragments(paragraph)).toEqual([]);
    await disclosure.tap();
    await expect(paragraph).toBeHidden();
    await expect(verdict.getByTestId('btn-next-hand')).toBeEnabled();
    await expect(verdict).toBeVisible();
  });

  test('commits a draft power after the full rule has been exposed on mobile', async ({ page, request }) => {
    await prepareLocale(page, 'es-419');
    const draft = await beginDraft(page, request);
    const { power_id: chosen } = draft.starter!.draft_offers.at(-1)!;
    const card = page.getByTestId('btn-pick-starter-power-' + chosen);
    const details = card.locator('.power-rules-detail');
    await details.scrollIntoViewIfNeeded();
    expect(await hiddenTextFragments(details)).toEqual([]);
    await card.tap();
    await expectOwnedPower(request, chosen);
  });
});
