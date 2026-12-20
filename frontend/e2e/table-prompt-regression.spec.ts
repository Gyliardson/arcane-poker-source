import { expect, test, type Locator } from '@playwright/test';

async function layout(locator: Locator) {
  return locator.evaluate(node => {
    const box = node.getBoundingClientRect();
    const arena = node.closest('.poker-arena')!.getBoundingClientRect();
    const board = node.closest('.poker-arena')!.querySelector('.board-row')!.getBoundingClientRect();
    return { centerOffset: (box.left + box.right - arena.left - arena.right) / 2, boardY: board.top };
  });
}

test('independent duel centers the targeting prompt and keeps cancellation usable', async ({ page, request }, info) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
  })).toBeOK();
  await expect(await request.post('/api/grimoire/start', { data: {
    seed: 202603, open_reproduction: true, opponent_archetype: 'alquimista',
    p0_powers: ['investida_arcana', 'reescrever_destino', 'pressagio', 'escudo_arcano', 'transmutacao', 'ancora'],
  } })).toBeOK();
  await page.goto('/?view=grimoire');
  const investida = page.getByTestId('power-btn-investida_arcana');
  const rail = page.getByTestId('priority-horizon-rail');
  const ribbon = page.getByTestId('targeting-banner');
  const cancel = ribbon.getByTestId('btn-cancel-target');
  await expect(investida).toBeEnabled();
  for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768], [360, 640]]) {
    await page.setViewportSize({ width, height });
    const before = await layout(rail);
    await investida.click();
    await expect(ribbon).toBeVisible();
    const active = await layout(ribbon);
    expect(Math.abs(active.centerOffset)).toBeLessThanOrEqual(2);
    if (width >= 1024) expect(Math.abs(active.boardY - before.boardY)).toBeLessThanOrEqual(2);
    await cancel.scrollIntoViewIfNeeded();
    expect(await cancel.evaluate(node => {
      const rect = node.getBoundingClientRect();
      return [rect.left + 4, rect.right - 4].every(x =>
        node.contains(document.elementFromPoint(x, (rect.top + rect.bottom) / 2)));
    })).toBe(true);
    if (width === 1440 || width === 360) await ribbon.screenshot({ path: info.outputPath(`targeting-${width}.png`) });
    await cancel.press('Enter');
    await expect(ribbon).toBeHidden();
    await expect(investida).toBeEnabled();
    await expect(investida).toBeFocused();
    await expect(investida).toBeInViewport();
  }

  await investida.press('Enter');
  await expect(page.getByTestId('my-card-0')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(ribbon).toBeHidden();
  await expect(investida).toBeFocused();
});

test('classic reduced motion keeps the board stationary while selecting a card', async ({ page, request }) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
  })).toBeOK();
  await expect(await request.post('/api/run/new', { data: { seed: 1 } })).toBeOK();
  for (const id of ['transmutacao', 'olho_arcano', 'desorientar']) {
    await expect(await request.post('/api/run/draft', { data: { power_id: id } })).toBeOK();
  }
  await expect(await request.post('/api/run/equip', {
    data: { power_ids: ['transmutacao', 'olho_arcano', 'desorientar'] },
  })).toBeOK();

  await page.goto('/');
  await page.getByTestId('btn-open-dev-hub').click();
  await page.getByTestId('btn-continue-run').click();
  const rail = page.getByTestId('priority-horizon-rail');
  const transmute = page.getByTestId('power-btn-transmutacao');
  await expect(transmute).toBeEnabled();
  const before = await layout(rail);
  await transmute.click();
  const prompt = page.getByTestId('targeting-banner');
  await expect(prompt).toBeVisible();
  const during = await layout(prompt);
  expect(Math.abs(during.centerOffset)).toBeLessThanOrEqual(2);
  expect(Math.abs(before.boardY - during.boardY)).toBeLessThanOrEqual(2);
});

test('Codex shows a retry while the strategic catalog is unavailable', async ({ page }) => {
  await page.route('**/api/grimoire/catalog', route => route.abort(), { times: 1 });
  await page.goto('/');
  await page.getByTestId('btn-open-codex').click();
  const codex = page.getByTestId('codex-modal');
  await expect(codex.getByRole('alert')).toContainText('Não foi possível carregar o catálogo estratégico.');
  await expect(codex.getByRole('heading', { level: 2 })).toHaveText('Códice Arcano');
  await codex.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(codex.getByRole('heading', { level: 2 })).toContainText('18 poderes');
});

test('Codex keeps Close at the same touch point while the catalog arrives', async ({ page, request }) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
  })).toBeOK();
  await page.setViewportSize({ width: 320, height: 568 });
  await page.addInitScript(() => localStorage.setItem('arcane_poker_locale', 'en'));
  let deliver!: () => void;
  const held = new Promise<void>(resolve => { deliver = resolve; });
  await page.route('**/api/grimoire/catalog', async route => {
    await held;
    await route.continue();
  }, { times: 1 });
  await page.goto('/');
  const trigger = page.getByTestId('btn-open-codex');
  await trigger.click();
  const modal = page.getByTestId('codex-modal');
  const close = modal.getByRole('button', { name: 'Close' });
  let initial;
  try {
    await expect(modal.getByRole('heading', { level: 2 })).toHaveText('Arcane Codex');
    initial = await close.boundingBox();
    expect(initial).not.toBeNull();
  } finally {
    deliver();
  }
  await expect(modal.getByRole('heading', { level: 2 })).toContainText('18 Powers');
  const point = { x: initial!.x + initial!.width / 2, y: initial!.y + initial!.height / 2 };
  expect(await close.evaluate((button, { x, y }) =>
    button.contains(document.elementFromPoint(x, y)), point)).toBe(true);
  await page.mouse.click(point.x, point.y);
  await expect(modal).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('the rail withholds the turn while a normal-speed move is awaiting confirmation', async ({ page, request }) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'normal', reduced_motion: false, muted: true },
  })).toBeOK();
  await expect(await request.post('/api/lab/start', {
    data: { scenario_id: 'spellcasting_freedom', opponent_policy_id: 'passive' },
  })).toBeOK();

  let send!: () => void;
  const held = new Promise<void>(resolve => { send = resolve; });
  await page.route('**/api/lab/action', async route => {
    await held;
    await route.continue();
  }, { times: 1 });
  await page.goto('/?view=lab');
  const pass = page.getByTestId('btn-pass');
  const rail = page.getByTestId('priority-horizon-rail');
  await expect(pass).toBeEnabled();
  await expect(rail).toHaveAttribute('data-priority-owner', 'me');
  await pass.click();
  try {
    await expect(pass).toBeDisabled();
    await expect(rail).toContainText('Aguarde a resolução');
    await expect(rail).not.toContainText('Sua Vez');
  } finally {
    send();
  }
  await expect(page.getByTestId('btn-skip-playback')).toBeVisible();
  await page.getByTestId('btn-skip-playback').click();
  await expect(pass).toBeEnabled();
  await expect(rail).toHaveAttribute('data-priority-owner', 'me');
});
