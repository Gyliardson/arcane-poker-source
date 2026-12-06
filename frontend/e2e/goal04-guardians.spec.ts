import { expect, test, type APIRequestContext, type Locator } from '@playwright/test';
import path from 'node:path';
import type { JourneySessionPayloadDTO } from '../src/types/game';

const mode = 'chronicle';
const evidenceDir = process.env.ARCANE_HUD_EVIDENCE;

test.use({ video: evidenceDir ? 'on' : 'off' });

async function coveredElements(locator: Locator) {
  return locator.evaluateAll((elements) => elements.flatMap((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return [0.25, 0.5, 0.75].flatMap((fraction) => {
      const hit = document.elementFromPoint(left + width * fraction, top + height / 2);
      return element.contains(hit) ? [] : [`${element.getAttribute('title') ?? element.textContent} → ${hit?.className ?? 'outside viewport'}`];
    });
  }));
}

async function journey(request: APIRequestContext, endpoint: string, data: object = {}): Promise<JourneySessionPayloadDTO> {
  const result = await request.post(`/api/journey/${endpoint}`, { data: { mode, ...data } });
  expect(result.ok(), `${endpoint}: ${await result.text()}`).toBeTruthy();
  return result.json();
}

test('Crônicas presents the Guardian rules and keeps a crowded rival HUD reachable', async ({ page, request }, testInfo) => {
  await request.post('/api/settings', {
    data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
  });
  try {
    let data = await journey(request, 'new', { seed: 202601 });
    expect(data.chronicle_stages).toBe(3);
    data = await journey(request, 'starter/core', { core_id: data.starter!.core_offers[0].core_id });
    for (let slot = 0; slot < 3; slot++) {
      data = await journey(request, 'starter/draft', { power_id: data.starter!.draft_offers[0].power_id });
    }
    await journey(request, 'map/travel', { node_id: 'c1_gate' });
    data = await journey(request, 'prep/start-duel');
    for (let step = 0; step < 140 && data.stage === 'match'; step++) {
      const match = data.match!;
      if (match.is_finished) {
        data = await journey(request, 'match/continue');
      } else if (match.awaiting_next_hand) {
        data = await journey(request, 'match/next-hand', {
          hand_number: match.hand_number,
          decision_token: data.grimoire_token,
        });
      } else {
        const action = match.legal_actions.find((candidate) => candidate.type === 'pass' || candidate.type === 'react_pass')
          ?? match.legal_actions[0];
        data = await journey(request, 'match/action', { ...action, decision_token: data.decision_token });
      }
    }
    expect(data.stage).toBe('reward');
    await journey(request, 'reward/skip');
    data = await journey(request, 'map/travel', { node_id: 'c1_prep' });
    await journey(request, 'event/choose', { choice_id: data.event!.choices.find((choice) => choice.enabled)!.choice_id });
    await journey(request, 'map/travel', { node_id: 'c1_merchant' });
    await journey(request, 'merchant/leave');
    data = await journey(request, 'map/travel', { node_id: 'c1_sanctuary' });
    data = await journey(request, 'event/choose', { choice_id: data.event!.choices.find((choice) => choice.enabled)!.choice_id });
    const boss = data.act_map!.nodes.find((node) => node.node_id === 'c1_guardian')!;
    const ability = boss.enemy!.guardian_ability!;
    const localizedCounterplay = 'A próxima revelação pode consumir a carta prevista. Guarde sua defesa até ver a combinação rival.';

    await page.goto('/?view=chronicle');
    await expect(page.getByTestId('map-node-inspector').getByText(ability.name)).toBeVisible();
    await page.getByTestId('btn-map-travel').click();
    await expect(page.getByTestId('journey-prep-screen').getByText(`Contrajogo ${localizedCounterplay}`, { exact: true })).toBeVisible();
    await page.getByTestId('btn-journey-start-duel').click();
    const indicator = page.getByTestId('guardian-insignia');
    await expect(indicator).toHaveAccessibleName(new RegExp(ability.name));
    await expect(page.locator('[data-guardian-domain="emerald"]')).toBeVisible();
    for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      await expect(indicator).toBeInViewport();
      const viewport = await page.evaluate(() => {
        const { clientWidth, scrollWidth } = document.documentElement;
        const overflowing = scrollWidth > clientWidth ? [...document.body.querySelectorAll('*')]
          .filter(element => element.getBoundingClientRect().right > clientWidth)
          .map(element => element.getAttribute('data-testid') ?? element.getAttribute('class') ?? element.tagName)
          .slice(0, 12) : [];
        return { scrollWidth, overflowing };
      });
      expect(viewport.scrollWidth, `Overflow em ${width}px: ${viewport.overflowing.join(', ')}`).toBeLessThanOrEqual(width);
      await indicator.focus();
      await page.keyboard.press('Enter');
      const counterplay = page.locator('.guardian-insignia-rules').getByText(localizedCounterplay, { exact: true });
      await expect(counterplay).toBeVisible();
      expect(await counterplay.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return Boolean(document.elementFromPoint(x + width / 2, y + height / 2)?.closest('.guardian-insignia-rules'));
      })).toBe(true);
      expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBe(0);
      await page.keyboard.press('Escape');
      await expect(indicator).toBeFocused();
    }
    await page.reload();
    await expect(indicator).toHaveAccessibleName(new RegExp(ability.name));

    // Start from the saved Guardian and combine authorized public states that rarely land on the same beat.
    let useLongLabels = false;
    let fillPlayerHud = false;
    await page.route('**/api/journey/session?mode=chronicle', async (route) => {
      const response = await route.fetch();
      const payload: JourneySessionPayloadDTO = await response.json();
      const match = payload.match!;
      const relics = payload.catalogs!.artifacts.slice(0, payload.catalogs!.limits.max_equipped_artifacts);
      match.opponent.active_artifacts = relics.map(({ artifact_id }) => artifact_id);
      match.opponent.focus = 1;
      match.opponent.silenced = true;
      match.opponent.catalyst_charges = 2;
      match.pact_credits = { me: 0, opponent: 2 };
      match.opponent.power_history = payload.powers_catalog.slice(0, 6).map(({ id }, index) => ({
        power_id: id, last_seen_hand: index === 0 ? null : 0,
      }));
      if (useLongLabels) {
        payload.encounter_meta!.enemy_id = 'fixture_long_guardian';
        payload.encounter_meta!.name = 'Vigia do Selo Esmeralda do Claustro da Primeira Travessia';
        const longPower = {
          ...payload.powers_catalog[0],
          id: 'fixture_long_power',
          name: 'Transmutação Precisa da Primeira Travessia',
        };
        payload.powers_catalog.push(longPower);
        match.opponent.power_history[0].power_id = longPower.id;
      }
      if (fillPlayerHud) {
        match.me.active_artifacts = match.opponent.active_artifacts;
        match.me.focus = 1;
        match.me.silenced = true;
        match.me.catalyst_charges = 2;
        match.pact_credits.me = 2;
      }
      await route.fulfill({ response, json: payload });
    });
    await page.reload();
    const relics = page.getByTestId('opp-relic-strip').locator('.hud-relic-pip');
    const observed = page.getByTestId('opponent-observed-powers');
    const powersPanel = page.getByRole('region', { name: 'Dossiê de poderes observados' });
    const guardianPanel = page.getByRole('region', { name: ability.name });
    await expect(relics).toHaveCount(4);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));

    const viewports = [[1024, 768], [1280, 720], [1366, 820], [1440, 900], [1914, 915], [1920, 1080], [2560, 1080]];
    const audit = [];
    const phase = page.locator('.phase-header-band');
    const rivalReadouts = page.locator('.enemy-stats-line > :not(.hud-relic-strip)').or(relics).or(indicator).or(observed);
    for (const [width, height] of viewports) {
      await page.setViewportSize({ width, height });
      const phaseTop = (await phase.boundingBox())!.y;
      const violations = await coveredElements(rivalReadouts);
      audit.push({ viewport: `${width}x${height}`, violations });
      const identityRight = await page.locator('.enemy-identity').evaluate((element) => element.getBoundingClientRect().right);
      const statsRight = await rivalReadouts.evaluateAll((elements) => Math.max(...elements.map((el) => el.getBoundingClientRect().right)));
      expect(statsRight).toBeLessThanOrEqual(identityRight + 1);
      if (evidenceDir && width === 1280) {
        await page.screenshot({ path: path.join(evidenceDir, 'hud-1280.png') });
      }
      await observed.press('Space');
      await expect(powersPanel).toBeFocused();
      await expect(powersPanel.getByRole('listitem')).toHaveCount(6);
      expect(await coveredElements(powersPanel.getByRole('listitem'))).toEqual([]);
      expect(await coveredElements(relics.or(indicator).or(observed))).toEqual([]);
      const phaseBox = (await phase.boundingBox())!;
      expect((await powersPanel.boundingBox())!.y).toBeGreaterThanOrEqual(phaseBox.y + phaseBox.height - 1);
      if (evidenceDir && width === 1280) {
        await page.screenshot({ path: path.join(evidenceDir, 'hud-powers-1280.png') });
      }
      await indicator.press('Enter');
      await expect(powersPanel).toHaveCount(0);
      await expect(guardianPanel).toBeFocused();
      const counterplay = guardianPanel.getByText(localizedCounterplay, { exact: true });
      await expect(counterplay).toBeVisible();
      expect(await coveredElements(counterplay)).toEqual([]);
      if (evidenceDir && width === 1280) {
        await page.screenshot({ path: path.join(evidenceDir, 'hud-guardian-1280.png') });
      }
      await page.keyboard.press('Escape');
      await expect(guardianPanel).toHaveCount(0);
      await expect(indicator).toBeFocused();
      expect(Math.abs((await phase.boundingBox())!.y - phaseTop)).toBeLessThanOrEqual(2);
    }
    await testInfo.attach('rival-hud-hit-testing', { body: JSON.stringify(audit, null, 2), contentType: 'application/json' });
    expect(audit.flatMap(({ viewport, violations }) => violations.map((violation) => `${viewport}: ${violation}`))).toEqual([]);

    // A 1280x720 window at 125% zoom offers a 1024x576 CSS viewport.
    await page.setViewportSize({ width: 1024, height: 576 });
    useLongLabels = true;
    await page.reload();
    await expect(page.getByText('Vigia do Selo Esmeralda do Claustro da Primeira Travessia').first()).toBeVisible();
    await observed.click();
    const longPowerName = powersPanel.getByText('Transmutação Precisa da Primeira Travessia');
    await expect(longPowerName).toBeVisible();
    expect(await longPowerName.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const lastObservedPower = powersPanel.getByRole('listitem').last();
    await page.keyboard.press('End');
    await expect(lastObservedPower).toBeInViewport();
    expect(await coveredElements(lastObservedPower)).toEqual([]);
    expect(await coveredElements(relics.or(indicator).or(observed))).toEqual([]);
    await page.getByTestId('match-scoreboard').click();
    await expect(powersPanel).toHaveCount(0);

    // With both HUDs populated, the compact layout must fit the 150% zoom viewport.
    fillPlayerHud = true;
    useLongLabels = false;
    await page.setViewportSize({ width: 900, height: 537 });
    await page.reload();
    const playerStrip = page.getByTestId('my-relic-strip');
    await expect(playerStrip.locator('.hud-relic-pip')).toHaveCount(4);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(900);
    await playerStrip.scrollIntoViewIfNeeded();
    expect(await coveredElements(playerStrip.locator('.hud-relic-pip'))).toEqual([]);
    await page.getByTestId('btn-toggle-dock-rules').click();
    const rules = page.getByTestId('dock-rules-dialog');
    await expect(rules).toBeVisible();
    await expect(rules.locator('.power-rules-detail')).toHaveCount(4);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('btn-toggle-dock-rules')).toBeFocused();
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false, muted: false } });
  }
});
