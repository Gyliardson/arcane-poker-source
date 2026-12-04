import { expect, test, type Page } from '@playwright/test';

test.use({ video: { mode: 'on', size: { width: 1366, height: 820 } } });

async function waitForAction(page: Page, allowSkip = true) {
  const pass = page.getByTestId('btn-pass');
  const skip = page.getByTestId('btn-skip-playback');
  if (allowSkip) {
    await expect(pass).toBeVisible();
    await expect.poll(async () => {
      if (await skip.isVisible()) await skip.click({ timeout: 500 }).catch(() => {});
      return pass.isEnabled();
    }).toBe(true);
  } else {
    await expect(pass).toBeEnabled({ timeout: 30_000 });
  }
}

test('P03.2A playtest setup, private choice by keyboard, reload and closed seed', async ({ page, request }, info) => {
  await request.post('/api/settings', { data: { animation_speed: 'normal', reduced_motion: false, muted: false } });
  await page.goto('/');
  await page.getByTestId('btn-open-dev-hub').click();
  await page.getByTestId('btn-open-power-lab').click();
  const setup = page.getByTestId('power-lab-setup');
  const configure = page.getByTestId('btn-lab-setup');
  await expect(setup.or(configure).first()).toBeVisible();
  if (!(await setup.isVisible())) await configure.click();
  await setup.getByRole('combobox', { name: 'Condição' }).selectOption('investida');
  await setup.getByRole('combobox', { name: 'Rival' }).selectOption('passive');
  await setup.getByRole('checkbox', { name: 'Reprodução aberta' }).uncheck();
  await page.screenshot({ path: info.outputPath('laboratorio.png') });
  await setup.getByRole('button', { name: 'Iniciar ensaio' }).click();
  await waitForAction(page, false);
  await expect(page.getByTestId('lab-seed-chip')).toHaveCount(0);

  const investida = page.getByTestId('power-btn-investida_arcana');
  await investida.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('my-card-2')).not.toHaveAttribute('role', 'button');
  await page.getByTestId('my-card-0').focus();
  await page.keyboard.press('Enter');
  const choice = page.getByTestId('modal-investida');
  await expect(choice).toBeVisible();
  await expect(choice.getByRole('button')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(choice).toBeVisible();
  await page.reload();
  await expect(choice).toBeVisible();
  await page.screenshot({ path: info.outputPath('investida-escolha.png') });

  const keep = choice.getByTestId('investida-choice-2');
  await keep.focus();
  await page.keyboard.press('Enter');
  await expect(choice).toBeHidden();
  await waitForAction(page, false);
  await expect(page.getByTestId('match-log')).toContainText('Você manteve a própria carta ao concluir Investida Arcana.');
  await expect(page.getByTestId('opp-card-0')).toHaveAttribute('aria-label', 'Carta oculta');
  const session = await (await request.get('/api/powers/session')).json();
  expect(session.match.me.powers_used).toBe(1);
  expect(session.config.seed).toBeUndefined();
});

const sizes = [
  { width: 1440, height: 900, speed: 'normal' },
  { width: 1366, height: 820, speed: 'fast' },
  { width: 1280, height: 720, speed: 'reduced' },
  { width: 1024, height: 768, speed: 'reduced' },
];

for (const { width, height, speed } of sizes) {
  test(`Catalisador · ${width} × ${height} · ${speed}`, async ({ page, request }, info) => {
    await page.setViewportSize({ width, height });
    await request.post('/api/settings', { data: { animation_speed: speed, reduced_motion: speed === 'reduced', muted: speed === 'reduced' } });
    const started = await request.post('/api/powers/start', { data: {
      power_condition: 'catalisador', opponent_policy_id: 'passive', open_reproduction: true, seed: 40,
    } });
    expect(started.ok()).toBe(true);
    await page.goto('/?view=powers');
    await waitForAction(page);
    const dock = page.getByTestId('powers-dock');
    const openingBox = await dock.boundingBox();
    await expect(page.getByTestId('lab-seed-chip')).toHaveText(/Seed pública #40/);
    await page.getByTestId('power-btn-catalisador').click();
    await waitForAction(page, speed !== 'normal');
    await expect(page.getByTestId('catalyst-charges-me')).toContainText('Catalisador 2');
    await expect(page.getByTestId('power-btn-oraculo').locator('.cost-crystal')).toContainText('2');

    const installedBox = await dock.boundingBox();
    expect(openingBox).not.toBeNull();
    expect(installedBox).not.toBeNull();
    expect(Math.abs(installedBox!.y - openingBox!.y)).toBeLessThanOrEqual(2);
    expect(installedBox!.x + installedBox!.width).toBeLessThanOrEqual(width + 1);
    expect(installedBox!.y + installedBox!.height).toBeLessThanOrEqual(height + 2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    if (speed === 'reduced') {
      expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
      await expect(page.getByTestId('btn-toggle-mute')).toHaveAttribute('aria-pressed', 'true');
    }
    await page.screenshot({ path: info.outputPath(`catalisador-${width}.png`) });

    await page.getByTestId('power-btn-oraculo').click();
    const skip = page.getByTestId('btn-skip-playback');
    await expect.poll(async () => {
      if (await skip.isVisible()) await skip.click({ timeout: 500 }).catch(() => {});
      return page.getByTestId('modal-oraculo').isVisible();
    }).toBe(true);
    await page.getByTestId('oraculo-keep').click();
    await waitForAction(page);
    await expect(page.getByTestId('catalyst-charges-me')).toContainText('Catalisador 1');
    await page.reload();
    await expect(page.getByTestId('catalyst-charges-me')).toContainText('Catalisador 1');

    await page.getByTestId('btn-concentrate').click();
    await waitForAction(page);
    await page.getByTestId('power-btn-reescrever_destino').click();
    await page.getByTestId('comm-card-0').click();
    await waitForAction(page);
    await expect(page.getByTestId('catalyst-charges-me')).toHaveCount(0);
  });
}
