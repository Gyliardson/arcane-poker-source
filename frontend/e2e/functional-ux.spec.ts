import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type APIRequestContext, type Locator, type Page } from '@playwright/test';

const locales = ['pt-BR', 'en', 'es-419'] as const;
const desktop = [[1440, 900], [1366, 820], [1280, 720], [1024, 768]] as const;
const evidence = process.env.ARCANE_B1_EVIDENCE;
test.use({ channel: evidence ? 'msedge' : undefined });

async function capture(page: Page, name: string, fullPage = false) {
  if (!evidence) return;
  await mkdir(evidence, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(evidence, name + '.png'), fullPage });
}

async function modalContract(page: Page, overlay: Locator, behind: Locator, role = 'dialog') {
  await expect(overlay).toBeVisible();
  expect(await overlay.evaluate((node) => node.matches('dialog:modal'))).toBe(true);
  await expect.poll(() => overlay.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  const dialogName = await overlay.evaluate((node) => {
    const title = node.getAttribute('aria-labelledby');
    return title ? document.getElementById(title)?.textContent?.trim() : node.getAttribute('aria-label');
  });
  expect(dialogName).toBeTruthy();
  const session = await page.context().newCDPSession(page);
  try {
    const tree = await session.send('Accessibility.getFullAXTree');
    expect(tree.nodes.some(node => !node.ignored && node.role?.value === role && node.name?.value === dialogName)).toBe(true);
    const dom = await session.send('DOM.getDocument');
    const selector = await behind.evaluate(node => '[data-testid="' + node.getAttribute('data-testid') + '"]');
    const { nodeId } = await session.send('DOM.querySelector', { nodeId: dom.root.nodeId, selector });
    expect(nodeId).toBeGreaterThan(0);
    const partial = await session.send('Accessibility.getPartialAXTree', { nodeId, fetchRelatives: false });
    expect(partial.nodes[0].ignored).toBe(true);
  } finally {
    await session.detach();
  }
  await behind.evaluate((node: HTMLElement) => node.focus());
  await expect.poll(() => overlay.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  for (const key of ['Shift+Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab']) {
    await page.keyboard.press(key);
    await expect.poll(() => overlay.evaluate((node) => node.contains(document.activeElement))).toBe(true);
  }
}

async function reduceMotion(request: APIRequestContext) {
  await expect(await request.post('/api/settings', { data: {
    animation_speed: 'reduced', reduced_motion: true, muted: true,
  } })).toBeOK();
}

test.afterEach(async ({ request }) => {
  await expect(await request.post('/api/settings', { maxRetries: 1, data: {
    animation_speed: 'normal', reduced_motion: false, muted: false,
  } })).toBeOK();
});

for (const locale of locales) {
  test('Portal utilities isolate focus, expose modality and restore the trigger in ' + locale, async ({ page, request }) => {
    await reduceMotion(request);
    await page.addInitScript(lang => localStorage.setItem('arcane_poker_locale', lang), locale);
    await page.goto('/');
    for (const name of ['settings', 'codex']) {
      const trigger = page.getByTestId('btn-open-' + name);
      await trigger.press('Enter');
      const overlay = page.getByTestId(name + '-modal');
      await modalContract(page, overlay, page.getByTestId('btn-play-grimoire'));
      if (locale === 'pt-BR') await capture(page, 'depois-portal-' + name);
      await page.keyboard.press('Escape');
      await expect(overlay).toHaveCount(0);
      await expect(trigger).toBeFocused();
    }
    if (locale === 'pt-BR') await capture(page, 'depois-portal-desktop');
  });
}

test('duel rules leave the arena intact and the verdict requires a manual decision', async ({ page, request }) => {
  await reduceMotion(request);
  await expect(await request.post('/api/grimoire/start', { data: {
    seed: 40, open_reproduction: true, opponent_policy_id: 'passive',
    p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
  } })).toBeOK();
  await page.goto('/?view=grimoire');
  const dock = page.getByTestId('powers-dock');
  const trigger = page.getByTestId('btn-toggle-dock-rules');
  const pass = page.getByTestId('btn-pass');
  for (const [width, height] of [...desktop, [390, 844] as const]) {
    await page.setViewportSize({ width, height });
    await trigger.scrollIntoViewIfNeeded();
    const before = await dock.boundingBox();
    await trigger.press('Enter');
    const overlay = page.getByTestId('dock-rules-dialog');
    await expect(overlay).toBeVisible();
    const details = overlay.locator('.power-rules-detail');
    await expect(details).toHaveCount(4);
    const during = await dock.boundingBox();
    expect(during?.height).toBe(before?.height);
    expect(during?.y).toBe(before?.y);
    for (const detail of await details.all()) {
      await detail.scrollIntoViewIfNeeded();
      const hit = await detail.evaluate((node) => {
        const box = node.getBoundingClientRect();
        const card = node.closest('.modal-card')!.getBoundingClientRect();
        const point = document.elementFromPoint((box.left + box.right) / 2, (box.top + box.bottom) / 2);
        return box.left >= card.left && box.right <= card.right && node.contains(point);
      });
      expect(hit).toBe(true);
    }
    if (width === 390) {
      const ruleList = overlay.getByRole('region', { name: 'Ver Regras' });
      await ruleList.press('Home');
      await expect(details.first()).toBeInViewport();
      await ruleList.press('End');
      await expect(details.last()).toBeInViewport();
    }
    if (width === 1366) await capture(page, 'depois-dock-regras');
    await page.keyboard.press('Escape');
    await expect(overlay).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }

  await page.setViewportSize({ width: 1366, height: 820 });
  await capture(page, 'depois-mesa-repouso');
  const chronicle = page.getByRole('region', { name: 'Crônica do Duelo' });
  await chronicle.press('End');
  await expect(chronicle).toBeFocused();
  const rulesTrigger = page.getByTestId('btn-duel-rules');
  await rulesTrigger.press('Enter');
  await modalContract(page, page.getByTestId('duel-rules-modal'), pass);
  await capture(page, 'depois-regras-duelo');
  await page.keyboard.press('Escape');
  await expect(rulesTrigger).toBeFocused();
  for (let phase = 0; phase < 5; phase++) await pass.click();
  const verdict = page.getByTestId('showdown-overlay');
  await modalContract(page, verdict, rulesTrigger);
  await page.keyboard.press('Escape');
  await expect(verdict).toBeVisible();
  await capture(page, 'depois-showdown');
  await verdict.getByTestId('btn-next-hand').press('Enter');
  await expect(verdict).toHaveCount(0);
  await expect(page.getByTestId('game-table')).toBeFocused();
});

async function startExpedition(request: APIRequestContext, seed: number) {
  let response = await request.post('/api/journey/new', { data: { seed, mode: 'expedition' } });
  await expect(response).toBeOK();
  let state = await response.json();
  response = await request.post('/api/journey/starter/core', { data: {
    mode: 'expedition', core_id: state.starter.core_offers[0].core_id,
  } });
  await expect(response).toBeOK();
  state = await response.json();
  for (let i = 0; i < 3; i++) {
    response = await request.post('/api/journey/starter/draft', { data: {
      mode: 'expedition', power_id: state.starter.draft_offers[0].power_id,
    } });
    await expect(response).toBeOK();
    state = await response.json();
  }
  return state;
}

test('map captions fit the clipping container and the drawer returns focus to its trigger', async ({ page, request }) => {
  await reduceMotion(request);
  await startExpedition(request, 73737);
  await page.goto('/');
  for (const locale of locales) {
    await page.evaluate(lang => localStorage.setItem('arcane_poker_locale', lang), locale);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?view=expedition');
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    const labels = page.locator('.map-node-caption');
    await expect(labels.first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.getByTestId('arcane-map-canvas').scrollIntoViewIfNeeded();
    expect(await labels.evaluateAll(nodes => nodes.filter(node => {
      const label = node.getBoundingClientRect();
      const area = node.closest('.arcane-map-nodes-layer')!.getBoundingClientRect();
      const text = document.createRange();
      text.selectNodeContents(node);
      const caption = node as HTMLElement;
      caption.style.pointerEvents = 'auto';
      const covered = Array.from(text.getClientRects()).some(rect => {
        const y = (rect.top + rect.bottom) / 2;
        return [0.08, 0.5, 0.92].some(fraction => {
          const x = rect.left + rect.width * fraction;
          return !caption.contains(document.elementFromPoint(x, y));
        });
      });
      caption.style.removeProperty('pointer-events');
      return covered || label.left < area.left || label.right > area.right || node.scrollWidth > node.clientWidth;
    }).map(node => node.textContent))).toEqual([]);
    if (locale === 'es-419') await capture(page, 'depois-mapa-es-390', true);
  }
  await page.setViewportSize({ width: 1024, height: 768 });
  const trigger = page.getByTestId('btn-map-open-grimoire');
  await trigger.press('Enter');
  const drawer = page.getByTestId('map-grimoire-drawer');
  await modalContract(page, drawer, page.getByTestId('btn-map-travel'));
  await capture(page, 'depois-gaveta');
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('restart keeps a seeded expedition on cancel from both entrances and announces wager selection', async ({ page, request }) => {
  await reduceMotion(request);
  const started = await startExpedition(request, 1042);
  const firstDuel = started.nodes.find((node: { node_id: string; kind: string }) =>
    node.kind === 'duel' && started.act_map.available_node_ids.includes(node.node_id));
  expect(firstDuel).toBeTruthy();
  await expect(await request.post('/api/journey/map/travel', { data: {
    mode: 'expedition', node_id: firstDuel.node_id,
  } })).toBeOK();
  await page.goto('/?view=expedition');
  await expect(page.getByTestId('journey-prep-screen')).toBeVisible();
  const wager = page.getByTestId('btn-wager-aposta_duelista');
  await expect(wager).toHaveAttribute('aria-pressed', 'false');
  await wager.press('Space');
  await expect(wager).toHaveAttribute('aria-pressed', 'true');
  expect(await wager.ariaSnapshot()).toContain('[pressed]');
  await capture(page, 'depois-contrato');
  await wager.press('Space');
  await expect(wager).toHaveAttribute('aria-pressed', 'false');

  let restartRequests = 0;
  page.on('request', req => {
    if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/journey/new') restartRequests++;
  });
  const top = page.getByTestId('btn-journey-abandon');
  await top.press('Enter');
  const dialog = page.getByTestId('journey-restart-dialog');
  await expect(dialog.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await modalContract(page, dialog, page.getByTestId('btn-journey-start-duel'), 'alertdialog');
  await capture(page, 'depois-reinicio');
  await page.keyboard.press('Escape');
  await expect(top).toBeFocused();
  await page.goto('/');
  const portal = page.getByTestId('btn-new-expedition');
  await portal.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(portal).toBeFocused();
  expect(restartRequests).toBe(0);
  const preserved = await (await request.get('/api/journey/session?mode=expedition')).json();
  expect(preserved.stage).toBe('prep');
  expect(preserved.build.grimoire_formation).toEqual(started.build.grimoire_formation);
  expect(preserved.act_map.current_node_id).not.toBeNull();

  await portal.press('Enter');
  await dialog.getByRole('button', { name: 'Recomeçar' }).click();
  await expect(page.getByTestId('journey-core-screen')).toBeVisible();
  expect(restartRequests).toBe(1);
});

test('the map drawer reports a rejected loadout change and keeps the saved formation', async ({ page, request }) => {
  await reduceMotion(request);
  const before = await startExpedition(request, 73737);
  await page.goto('/?view=expedition');
  const trigger = page.getByTestId('btn-map-open-grimoire');
  await trigger.press('Enter');
  const drawer = page.getByTestId('map-grimoire-drawer');
  const first = drawer.getByRole('button', { name: /^Fixo 1\b/ });
  const second = drawer.getByRole('button', { name: /^Fixo 2\b/ });
  const beforeFormation = before.build.grimoire_formation;
  await page.route('**/api/journey/prep/loadout', route => route.fulfill({
    status: 409, json: { message_key: 'errors.invalidCommand' },
  }), { times: 1 });
  await first.press('Enter');
  await second.press('Enter');
  await expect(drawer.getByRole('alert')).toHaveText('Confira suas escolhas e tente novamente.');
  const formation = async () => {
    const response = await request.get('/api/journey/session?mode=expedition');
    await expect(response).toBeOK();
    return (await response.json()).build.grimoire_formation;
  };
  expect(await formation()).toEqual(beforeFormation);
  await first.press('Enter');
  await second.press('Enter');
  await expect(drawer.getByRole('alert')).toHaveCount(0);
  const [one, two, ...rest] = beforeFormation;
  await expect.poll(formation).toEqual([two, one, ...rest]);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});
