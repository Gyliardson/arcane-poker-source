import { expect, test } from '@playwright/test';
import { chooseOption } from './choice-control';

test('prepare, play, adapt every hand and resume a strategic grimoire', async ({ page, request }, testInfo) => {
  const settings = await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true, muted: true } });
  expect(settings.ok()).toBe(true);
  try {
    const fixture = await request.post('/api/grimoire/start', { data: {
      open_reproduction: true,
      seed: 40,
      opponent_policy_id: 'passive',
      p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
    } });
    await expect(fixture).toBeOK();

    // 1. Primary Strategic Duel entry is clean (no lab selectors)
    await page.goto('/');
    await page.getByTestId('btn-play-grimoire').click();
    const setup = page.getByTestId('grimoire-setup');
    const editFormation = page.getByTestId('btn-duel-grimoire');
    await expect(setup.or(editFormation)).toBeVisible();
    if (await editFormation.isVisible()) await editFormation.click();
    await expect(setup).toBeVisible();
    await expect(setup.getByLabel('Perfil do duelo')).toHaveCount(0);
    await expect(setup.getByLabel('Política do rival')).toHaveCount(0);
    await expect(setup.getByLabel('Reprodução aberta')).toHaveCount(0);
    await expect(setup.getByLabel('Formação sugerida')).toBeVisible();

    // 2. Lab view exposes deterministic controls for reproducible play/adaptation test
    await page.goto('/?view=grimoire-lab');
    await expect(setup.or(editFormation)).toBeVisible();
    if (await editFormation.isVisible()) await editFormation.click();
    await expect(setup).toBeVisible();
    await chooseOption(page, setup.getByRole('button', { name: 'Política do rival' }), 'passive');
    await chooseOption(page, setup.getByTestId('grimoire-power-0'), 'catalisador');
    await chooseOption(page, setup.getByTestId('grimoire-power-3'), 'escudo_arcano');
    await chooseOption(page, setup.getByTestId('grimoire-power-4'), 'oraculo');
    await setup.getByLabel('Reprodução aberta').check();
    await setup.getByLabel('Seed pública').fill('40');
    await page.screenshot({ path: testInfo.outputPath('preparacao.png') });
    await setup.getByRole('button', { name: 'Iniciar duelo' }).click();

    const dock = page.getByTestId('powers-dock');
    await expect(dock.locator('.power-card')).toHaveCount(4);
    for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      const cards = await dock.locator('.power-card').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
      expect(Math.max(...cards.map(({ y }) => y)) - Math.min(...cards.map(({ y }) => y))).toBeLessThanOrEqual(2);
      expect(Math.max(...cards.map(({ right }) => right))).toBeLessThanOrEqual(width);
      expect(Math.max(...cards.map(({ bottom }) => bottom))).toBeLessThanOrEqual(height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    await expect(page.getByTestId('priority-horizon-rail')).toHaveCount(1);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
    await page.screenshot({ path: testInfo.outputPath('quatro-poderes.png') });

    // Hand 1 Showdown: adaptation panel is immediately visible without expanding <details>
    const verdict = page.getByTestId('showdown-overlay');
    for (let phase = 0; phase < 5; phase++) await page.getByTestId('btn-pass').click();
    await expect(verdict).toBeVisible();
    const adaptPanel = verdict.getByTestId('grimoire-adaptation-panel');
    await expect(adaptPanel).toBeVisible();
    await expect(adaptPanel.getByText('Troca gratuita e opcional')).toBeVisible();

    // Selecting a reserve updates selection and CTA WITHOUT advancing the duel immediately
    await adaptPanel.getByTestId('adapt-reserve-oraculo').click();
    await expect(verdict).toBeVisible();
    await expect(adaptPanel.getByTestId('adapt-reserve-oraculo')).toHaveAttribute('aria-checked', 'true');
    await expect(verdict.getByTestId('btn-next-hand')).toContainText('Trocar por Oráculo e Próxima Mão');
    await page.screenshot({ path: testInfo.outputPath('adaptacao.png') });

    // Confirming advances to Hand 2 with Oráculo equipped
    await verdict.getByTestId('btn-next-hand').click();
    await expect(dock.getByText('Oráculo', { exact: true })).toBeVisible();
    await page.reload();
    await expect(dock.getByText('Oráculo', { exact: true })).toBeVisible();

    // Hand 2 Showdown: consecutive swap back to Escudo Arcano is immediately allowed!
    for (let phase = 0; phase < 5; phase++) await page.getByTestId('btn-pass').click();
    await expect(verdict).toBeVisible();
    await expect(adaptPanel.getByTestId('adapt-reserve-escudo_arcano')).toBeEnabled();
    await adaptPanel.getByTestId('adapt-reserve-escudo_arcano').click();
    await verdict.getByTestId('btn-next-hand').click();
    await expect(dock.getByText('Escudo Arcano', { exact: true })).toBeVisible();

    await page.getByTestId('btn-duel-grimoire').click();
    await expect(setup.getByTestId('grimoire-power-3')).toHaveAttribute('data-choice-value', 'escudo_arcano');
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false, muted: false } });
  }
});

test('play Pacto, mark a rival card and dispel the effect', async ({ page, request }, testInfo) => {
  await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true } });
  try {
    const start = await request.post('/api/grimoire/start', { data: {
      open_reproduction: true, seed: 40, opponent_policy_id: 'passive',
      p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
    } });
    expect(start.ok()).toBe(true);
    await page.goto('/?view=grimoire');
    await page.getByTestId('power-btn-pacto_arcano').click();
    await page.getByTestId('my-card-0').click();
    await expect(page.getByText('Arcana 5/5', { exact: false }).first()).toBeVisible();
    await page.getByTestId('power-btn-marca_do_destino').click();
    await page.getByTestId('opp-card-0').click();
    const marker = page.getByTestId('opp-card-0').getByText('Marca', { exact: true });
    await expect(marker).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('marca.png') });
    await page.getByTestId('power-btn-dissipacao').click();
    await page.getByRole('dialog', { name: 'Dissipar qual efeito?' })
      .getByRole('button', { name: 'Marca do Destino · carta rival 1' }).click();
    await expect(marker).toHaveCount(0);
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false } });
  }
});

test('transpose by rank and suit and keep the deck count', async ({ page, request }, testInfo) => {
  await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true } });
  try {
    const start = await request.post('/api/grimoire/start', { data: {
      open_reproduction: true, seed: 40, opponent_policy_id: 'passive',
      p0_powers: ['transposicao_arcana', 'pressagio', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
    } });
    expect(start.ok()).toBe(true);
    await page.goto('/?view=grimoire');
    await page.getByTestId('btn-pass').click();
    await page.getByTestId('btn-pass').click();
    const power = page.getByTestId('power-btn-transposicao_arcana');
    await expect(power).toBeEnabled();
    const before = (await (await request.get('/api/grimoire/session')).json()).match;
    await power.click();
    await page.getByTestId('comm-card-0').click();
    const suits = page.getByRole('dialog', { name: /Escolher naipe para/ });
    await expect(suits).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath('transposicao-naipe.png') });
    await suits.getByRole('button', { name: / de / }).first().click();
    await expect(page.getByText('Transposição Arcana trocou', { exact: false })).toBeVisible();
    const after = (await (await request.get('/api/grimoire/session')).json()).match;
    expect(after.board.community[0].rank).toBe(before.board.community[0].rank);
    expect(after.board.community[0].suit).not.toBe(before.board.community[0].suit);
    expect(after.board.deck_remaining_count).toBe(before.board.deck_remaining_count - 1);
    expect(after.me.arcana).toBe(before.me.arcana - 3);
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false } });
  }
});

test('Investida V2 commits the target and Escolha counts one cast', async ({ page, request }, testInfo) => {
  const speed = process.env.ARCANE_PLAYTEST_SPEED === 'normal' ? 'normal' : 'fast';
  await request.post('/api/settings', { data: { animation_speed: speed, reduced_motion: false } });
  try {
    const start = await request.post('/api/grimoire/start', { data: {
      open_reproduction: true, seed: 40, opponent_policy_id: 'passive',
      p0_powers: ['investida_arcana', 'escolha_arcana', 'reescrever_destino', 'escudo_arcano', 'oraculo', 'ancora'],
    } });
    expect(start.ok()).toBe(true);
    await page.goto('/?view=grimoire');
    await page.getByTestId('power-btn-investida_arcana').click();
    await page.getByTestId('my-card-0').click();
    const investida = page.getByTestId('modal-investida');
    await expect(investida).toBeVisible();
    await expect(investida.getByTestId('investida-choice-2')).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath('investida-v2.png') });
    await investida.getByTestId('investida-choice-1').click();
    const escolha = page.getByTestId('power-btn-escolha_arcana');
    await escolha.click({ timeout: 25000 });
    await page.getByTestId('escolha-drawn-1').click();
    await page.getByTestId('escolha-replace-0').click();
    await expect(escolha.getByTitle('Usado 1 vez nesta mão', { exact: true })).toBeVisible({ timeout: 20000 });
    await expect(escolha.getByTitle('Usado 2 vezes nesta mão', { exact: true })).toHaveCount(0);
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false } });
  }
});

test('reaction keeps the four-power dock fixed', async ({ page, request }, testInfo) => {
  await request.post('/api/settings', { data: { animation_speed: 'reduced', reduced_motion: true } });
  try {
    const start = await request.post('/api/grimoire/start', { data: {
      seed: 3, open_reproduction: true, opponent_archetype: 'calculista', opponent_policy_id: 'strategic',
      p0_powers: ['escudo_arcano', 'ancora', 'pressagio', 'oraculo', 'desorientar', 'investida_arcana'],
    } });
    expect(start.ok()).toBe(true);
    await page.goto('/?view=grimoire');
    const viewports = [{ width: 1440, height: 900 }, { width: 1366, height: 820 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }];
    const dock = page.getByTestId('powers-dock');
    await expect(dock).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    const tops = [];
    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      tops.push((await dock.boundingBox())!.y);
    }
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('reaction-banner')).toBeVisible();
    const threat = (await page.locator('.reaction-banner-info').innerText()).trim();
    await expect(page.getByTestId('btn-react-pass')).toHaveAccessibleDescription(threat);
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Reação Defensiva');
    await expect(page.getByText('Reação Defensiva', { exact: true })).toHaveCount(1);
    for (const [index, viewport] of viewports.entries()) {
      await page.setViewportSize(viewport);
      expect(Math.abs((await dock.boundingBox())!.y - tops[index])).toBeLessThanOrEqual(2);
    }
    await page.screenshot({ path: testInfo.outputPath('reacao.png') });
    await page.getByTestId('btn-react-power').click();
    await expect(page.getByTestId('reaction-banner')).toBeHidden();
  } finally {
    await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false } });
  }
});
