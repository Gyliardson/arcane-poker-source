import { expect, test } from '@playwright/test';
import { chooseOption } from './choice-control';

test.use({ locale: 'en-US' });

test('browser locale, language selection and an in-progress duel share the same game state', async ({ page, request }) => {
  const settings = await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true } });
  expect(settings.ok()).toBe(true);
  try {
    const start = await request.post('/api/grimoire/start', { data: {
      open_reproduction: true,
      seed: 40,
      opponent_policy_id: 'passive',
      p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
    } });
    expect(start.ok()).toBe(true);
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.getByTestId('btn-play-grimoire')).toContainText('Independent Duel');
    await page.goto('/?view=grimoire');
    const table = page.getByTestId('game-table');
    await expect(table.getByTestId('priority-horizon-rail')).toContainText('Your turn');
    await expect(table.getByTestId('phase-indicator')).toContainText('Awakening');

    const sessionState = async () => {
      const reply = await request.get('/api/grimoire/session');
      expect(reply.ok()).toBe(true);
      const { match } = await reply.json();
      return { hand: match.me.hand, scores: match.scores, phase: match.phase, handNumber: match.hand_number, log: match.public_log };
    };
    const before = await sessionState();
    const commands: string[] = [];
    page.on('request', action => {
      if (action.method() === 'POST' && action.url().includes('/api/')) commands.push(action.url());
    });
    await page.getByTestId('duel-topbar').getByRole('button', { name: 'Settings' }).click();
    const language = page.getByTestId('settings-language');
    await expect(language).toHaveAttribute('data-choice-value', 'en');
    await chooseOption(page, language, 'es-419');
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-419');
    await expect(page.getByRole('dialog', { name: 'Configuración' })).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(table.getByTestId('priority-horizon-rail')).toContainText('Tu turno');
    await expect(table.getByTestId('phase-indicator')).toContainText('Despertar');
    await expect(table.getByTestId('match-log')).toContainText('Mano 1');
    expect(await sessionState()).toEqual(before);
    expect(commands).toEqual([]);

    const dock = table.getByTestId('powers-dock');
    for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768], [390, 844]]) {
      await page.setViewportSize({ width, height });
      await expect(dock.locator('.power-card')).toHaveCount(4);
      const cards = await dock.locator('.power-card').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()));
      expect(Math.max(...cards.map(({ right }) => right))).toBeLessThanOrEqual(width);
      if (width >= 1024) expect(Math.max(...cards.map(({ y }) => y)) - Math.min(...cards.map(({ y }) => y))).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es-419');
    await expect(table.getByTestId('priority-horizon-rail')).toContainText('Tu turno');
    expect(await sessionState()).toEqual(before);
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false } });
  }
});

test('Spanish and expanded text keep Portal and Settings within supported viewports', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('arcane_poker_locale', 'es-419'));
  await page.goto('/');
  await expect(page.getByTestId('btn-play-expedition')).toContainText(/Expedici[oó]n/i);
  await page.getByTestId('btn-open-settings').click();
  await expect(page.getByRole('dialog', { name: 'Configuración' })).toBeVisible();
  for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768], [390, 844]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByTestId('settings-language')).toBeInViewport();
  }
  await page.goto('/?pseudo=1');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-XA');
  await expect(page.getByTestId('btn-play-expedition')).toContainText('⟦');
  await page.getByTestId('btn-open-settings').click();
  await expect(page.getByTestId('settings-language')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test('switching language keeps a normal-speed playback paused at the authorized snapshot', async ({ page, request }) => {
  const settings = await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false } });
  expect(settings.ok()).toBe(true);
  const start = await request.post('/api/grimoire/start', { data: {
    open_reproduction: true,
    seed: 40,
    opponent_policy_id: 'passive',
    p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
  } });
  expect(start.ok()).toBe(true);

  await page.goto('/?view=grimoire');
  await page.getByTestId('btn-pass').click();
  const pause = page.getByTestId('btn-pause-playback');
  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');

  const phase = () => page.getByTestId('phase-indicator').locator('[aria-current="step"] .phase-emblem-svg').evaluate(svg => svg.outerHTML);
  const count = () => page.getByTestId('match-log').locator('.log-phase-tag').count();
  const before = { phase: await phase(), entries: await count() };
  await page.getByTestId('duel-topbar').getByRole('button', { name: 'Settings' }).click();
  await chooseOption(page, page.getByTestId('settings-language'), 'es-419');
  await expect(page.getByRole('dialog', { name: 'Configuración' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(pause).toHaveText('Reanudar');
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('btn-step-playback')).toHaveText('Paso >');
  expect({ phase: await phase(), entries: await count() }).toEqual(before);

  await page.getByTestId('btn-skip-playback').click();
  await expect(pause).toHaveCount(0);
  await expect(page.getByTestId('btn-pass')).toBeEnabled();
});

test('expanded Showdown text fits the narrow desktop table and phone', async ({ page, request }) => {
  const settings = await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true } });
  expect(settings.ok()).toBe(true);
  try {
    const start = await request.post('/api/grimoire/start', { data: {
      open_reproduction: true,
      seed: 40,
      opponent_policy_id: 'passive',
      p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
    } });
    expect(start.ok()).toBe(true);
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/?view=grimoire&pseudo=1');
    for (let phase = 0; phase < 5; phase++) await page.getByTestId('btn-pass').click();
    const verdict = page.getByTestId('showdown-overlay');
    await expect(verdict).toBeVisible();
    await expect(verdict.getByTestId('showdown-title')).toContainText('⟦');

    for (const [width, height] of [[1024, 768], [390, 844]]) {
      await page.setViewportSize({ width, height });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      const modal = verdict.getByTestId('showdown-table-mirror');
      expect(await modal.evaluate(element => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(1);
      await expect(verdict.getByTestId('btn-next-hand')).toBeEnabled();
    }
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false } });
  }
});
