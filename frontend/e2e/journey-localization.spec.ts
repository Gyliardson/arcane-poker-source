import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { chooseOption } from './choice-control';
import type { ActionDTO, JourneySessionPayloadDTO } from '../src/types/game';

test.use({ locale: 'en-US' });

async function journeyCommand(request: APIRequestContext, path: string, data: Record<string, unknown> = {}) {
  const response = await request.post(`/api/journey/${path}`, { data: { mode: 'chronicle', ...data } });
  expect(response.ok(), `${path}: ${response.status()}`).toBe(true);
  return await response.json() as JourneySessionPayloadDTO;
}

async function chapterOneReward(request: APIRequestContext) {
  let state = await journeyCommand(request, 'new', { seed: 202601 });
  state = await journeyCommand(request, 'starter/core', { core_id: state.starter!.core_offers[0].core_id });
  for (let slot = 0; slot < 3; slot++) {
    state = await journeyCommand(request, 'starter/draft', { power_id: state.starter!.draft_offers[0].power_id });
  }
  await journeyCommand(request, 'map/travel', { node_id: 'c1_gate' });
  state = await journeyCommand(request, 'prep/start-duel');
  for (let action = 0; action < 160 && state.match; action++) {
    const match = state.match;
    if (match.is_finished) return journeyCommand(request, 'match/continue');
    if (match.awaiting_next_hand) {
      state = await journeyCommand(request, 'match/next-hand', { hand_number: match.hand_number, decision_token: state.grimoire_token });
    } else {
      const legal: ActionDTO[] = match.legal_actions;
      const next = legal.find(({ type }) => type === 'pass' || type === 'react_pass') ?? legal[0];
      expect(next).toBeDefined();
      state = await journeyCommand(request, 'match/action', { ...next, decision_token: state.decision_token });
    }
  }
  throw new Error('The opening duel did not reach its result');
}

async function changeLanguage(page: Page, beforeName: string, locale: string) {
  await page.getByTestId('journey-topbar').getByRole('button', { name: beforeName }).click();
  await chooseOption(page, page.getByTestId('settings-language'), locale);
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('settings-language')).toHaveCount(0);
}

test('Chronicles keeps an unresolved choice through a language switch and localizes its actual result', async ({ page, request }) => {
  await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true, muted: true } });
  try {
    const reward = await chapterOneReward(request);
    expect(reward.stage).toBe('reward');
    await page.goto('/?view=chronicle');
    await expect(page.getByTestId('journey-reward-screen')).toContainText(/Collect \d+ Shards and 1 free refresh/);
    await page.getByTestId('btn-reward-skip').click();
    await page.getByTestId('map-node-c1_archive').click();
    await page.getByTestId('btn-map-travel').click();

    const choice = page.getByTestId('event-choice-estudar_mapas');
    await expect(choice).toContainText('Decipher the Cloister maps');
    await expect(choice).toContainText('scout up to 2 more spells, and gain 10 Shards');
    const read = async () => (await request.get('/api/journey/session?mode=chronicle')).json() as Promise<JourneySessionPayloadDTO>;
    const before = await read();
    await changeLanguage(page, 'Settings', 'es-419');
    await expect(choice).toContainText('Descifrar los mapas del Claustro');
    await expect(choice).toContainText('descubre hasta 2 poderes adicionales y gana 10 Fragmentos');
    await expect(page.getByTestId('journey-screen')).not.toContainText(/Text unavailable|Texto no disponible|Texto indisponível/);
    await expect(choice.getByRole('button', { name: /Descifrar los mapas del Claustro/ })).toBeEnabled();
    const after = await read();
    expect(after.event).toEqual(before.event);
    expect(after.build).toEqual(before.build);

    for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768], [390, 844]]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await expect(page.getByRole('heading', { name: /Archivo de los Sellos/i })).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0);
    await page.getByTestId('btn-choose-event-estudar_mapas').click();
    const outcome = page.getByTestId('map-outcome-banner');
    await expect(outcome).toContainText('Descifrar los mapas del Claustro');
    await expect(outcome).toContainText(/\+10 fragmentos/i);
    expect((await read()).build!.fragments).toBe(after.build!.fragments + 10);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-419');
    await expect(outcome).toContainText(/\+10 fragmentos/i);

    await page.goto('/?view=chronicle&pseudo=1');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en-XA');
    await expect(outcome).toContainText('⟦');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false, muted: false } });
  }
});

test('Chronicles shows translated merchant offers, costs and connection recovery on the existing save', async ({ page, request }) => {
  await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true, muted: true } });
  try {
    const reward = await chapterOneReward(request);
    expect(reward.stage).toBe('reward');
    await journeyCommand(request, 'reward/skip');
    const preparation = await journeyCommand(request, 'map/travel', { node_id: 'c1_prep' });
    expect(preparation.stage).toBe('event');
    await page.goto('/?view=chronicle');
    await expect(page.getByRole('heading', { name: 'Preparation Altar' })).toBeVisible();
    await expect(page.getByTestId('event-choice-calibra_reconhecimento')).toContainText('scout up to 2 more spells');
    await page.getByTestId('btn-choose-event-calibrar_grimorio').click();
    await expect(page.getByTestId('journey-map-screen')).toBeVisible();
    const merchant = await journeyCommand(request, 'map/travel', { node_id: 'c1_merchant' });
    expect(merchant.stage).toBe('merchant');

    const journeySession = (url: URL) => url.pathname === '/api/journey/session' && url.searchParams.get('mode') === 'chronicle';
    await page.route(journeySession, route => route.abort());
    await page.goto('/?view=chronicle');
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
    await page.unroute(journeySession);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    const screen = page.getByTestId('journey-merchant-screen');
    await expect(screen.getByRole('heading', { name: 'Merchant', exact: true })).toBeVisible();
    const stock = merchant.merchant!.offers;
    const service = stock.find(offer => offer.kind === 'service')!;
    const serviceCard = page.getByTestId(`merchant-offer-${service.offer_id}`);
    await expect(serviceCard).toContainText(service.target_id === 'heal_life' ? 'Vitality Tonic' : 'Scouting Dossier');
    await changeLanguage(page, 'Settings', 'es-419');
    await expect(screen.getByRole('heading', { name: 'Mercader', exact: true })).toBeVisible();
    await expect(serviceCard).toContainText(service.target_id === 'heal_life' ? 'Tónico de vitalidad' : 'Informe de reconocimiento');
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const balance = screen.locator('.merchant-purse-pill');
      const contained = await balance.evaluate(node => {
        const parent = node.closest('.vh-merchant-host-bar')!.getBoundingClientRect();
        const bounds = node.getBoundingClientRect();
        return bounds.left >= parent.left && bounds.right <= Math.min(parent.right, innerWidth);
      });
      expect(contained, 'The balance must fit its chamber header').toBe(true);
    }
    const current = await (await request.get('/api/journey/session?mode=chronicle')).json() as JourneySessionPayloadDTO;
    expect(current.merchant).toEqual(merchant.merchant);
    expect(current.build).toEqual(merchant.build);
    await expect(screen).not.toContainText(/Text unavailable|Texto no disponible|Texto indisponível/);

    await serviceCard.getByRole('button', { name: /^Comprar\s*\(/ }).click();
    await expect(serviceCard.getByRole('button', { name: /^Comprado\s*\(/ })).toBeDisabled();
    const after = await (await request.get('/api/journey/session?mode=chronicle')).json() as JourneySessionPayloadDTO;
    expect(after.build!.fragments).toBe(current.build!.fragments - service.price);
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false, muted: false } });
  }
});

test('all opening reward offers and branch text are reachable on compact screens', async ({ page, request }) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
  })).toBeOK();
  try {
    const reward = await chapterOneReward(request);
    expect(reward.reward?.offers).toHaveLength(4);
    const upgrade = reward.reward!.offers.find(offer => (offer.branches?.length ?? 0) > 1)!;
    const branch = upgrade.branches![1];
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?view=chronicle');
    await changeLanguage(page, 'Settings', 'es-419');
    const screen = page.getByTestId('journey-reward-screen');
    const cards = screen.locator('article');
    await expect(cards).toHaveCount(4);
    for (const [width, height] of [[390, 844], [320, 568], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      const actions = screen.getByRole('button');
      for (const action of await actions.all()) {
        await action.scrollIntoViewIfNeeded();
        const visiblePixels = await action.evaluate(node => {
          const box = node.getBoundingClientRect();
          return [0.1, 0.5, 0.9].every(fraction =>
            node.contains(document.elementFromPoint(box.left + box.width * fraction, box.top + box.height / 2)));
        });
        expect(visiblePixels, await action.innerText()).toBe(true);
      }
      const clipped = await cards.evaluateAll(nodes => {
        const shell = nodes[0].closest('.reward-vault-shell')!.getBoundingClientRect();
        const bounds = { left: Math.max(0, shell.left), right: Math.min(innerWidth, shell.right) };
        return nodes.flatMap(node => {
          const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
          const outside: string[] = [];
          for (let text = walker.nextNode(); text; text = walker.nextNode()) {
            if (!text.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(text);
            if (Array.from(range.getClientRects()).some(rect => rect.left < bounds.left || rect.right > bounds.right)) {
              outside.push(text.textContent.trim());
            }
          }
          return outside;
        });
      });
      expect(clipped, `Reward text clipping at ${width}px`).toEqual([]);
    }
    const pick = page.getByTestId(`btn-claim-branch-${branch.upgrade_id}`);
    await pick.press('Enter');
    await expect(page.getByTestId('journey-map-screen')).toBeVisible();
    const after = await (await request.get('/api/journey/session?mode=chronicle')).json() as JourneySessionPayloadDTO;
    const powerId = String(upgrade.payload.power_id);
    expect(after.build!.power_upgrades[powerId]).toBe(branch.upgrade_id);
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false, muted: false } });
  }
});
