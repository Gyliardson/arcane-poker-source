import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

async function post(request: APIRequestContext, path: string, data: Record<string, unknown> = {}) {
  const response = await request.post(path, { data });
  expect(response.ok(), path).toBe(true);
  return response.json();
}

async function playPasses(page: Page) {
  for (let phase = 0; phase < 5; phase++) {
    const pass = page.getByTestId('btn-pass');
    await expect(pass).toBeEnabled();
    await Promise.all([
      page.waitForResponse((response) => response.url().endsWith('/api/lab/action')),
      pass.click(),
    ]);
  }
  await expect(page.getByTestId('showdown-overlay')).toBeVisible();
}

test('P02 main uses MD5 and switching surfaces preserves the laboratory save', async ({ page, request }) => {
  await post(request, '/api/lab/start', { seed: 213, hands_to_win_match: 2, opponent_policy_id: 'passive' });
  await post(request, '/api/duel/start', { seed: 6247496 });
  await page.goto('/?view=lab');
  await expect(page.getByTestId('lab-rules-generation')).toHaveText('Regras P01');
  await expect(page.getByTestId('match-scoreboard')).toContainText('MD3');
  await page.getByTestId('btn-lab-setup').click();
  await page.getByRole('button', { name: 'Melhor de 5' }).click();
  await page.getByLabel('Recuperação entre mãos').selectOption('3');
  await page.getByRole('combobox', { name: 'Concentrar', exact: true }).selectOption('capacity');
  const formatsRight = await page.locator('.lab-match-formats button').evaluateAll((buttons) =>
    Math.max(...buttons.map((button) => button.getBoundingClientRect().right)),
  );
  const policy = await page.getByTestId('lab-select-policy').boundingBox();
  expect(policy).not.toBeNull();
  expect(formatsRight).toBeLessThanOrEqual(policy!.x);
  await page.keyboard.press('Escape');
  await page.getByTestId('btn-lab-rules').click();
  await page.getByRole('button', { name: 'Jogar Duelo Arcano com as regras atuais' }).click();
  await expect(page.getByTestId('main-duel-screen')).toBeVisible();
  await expect(page.getByTestId('match-scoreboard')).toContainText('MD5');
  await expect(page.locator('.score-pip')).toHaveCount(6);
  await page.getByTestId('btn-duel-rules').click();
  const rules = page.getByTestId('duel-rules-modal');
  await expect(rules).toContainText('Entre mãos, você guarda o saldo e recupera até 3 Arcana.');
  await expect(rules).toContainText('Consome o Foco ativo.');
  await expect(rules).toContainText('Se ninguém atingir a meta após 8 mãos, o confronto termina empatado.');
  const savedLab = await (await request.get('/api/lab/session')).json();
  expect(savedLab.config.seed).toBe(213);
  expect(savedLab.variant.hands_to_win_match).toBe(2);
});

test('P02 browser comeback and persistent recovery without motion', async ({ page, request }, testInfo) => {
  await post(request, '/api/settings', { animation_speed: 'reduced', reduced_motion: true });
  const started = performance.now();
  try {
    await post(request, '/api/lab/start', {
      seed: 40, hands_to_win_match: 3, arcana_recovery: 3,
      concentrate_mode: 'spend_focus', opponent_policy_id: 'passive',
    });
    await page.goto('/?view=lab');
    await expect(page.getByTestId('lab-rules-generation')).toHaveText('Regras P02');
    await expect(page.getByTestId('match-scoreboard')).toContainText('MD5');

    for (const [idx, [me, rival]] of [[0, 1], [0, 2], [1, 2], [2, 2], [3, 2]].entries()) {
      await playPasses(page);
      await expect(page.getByTestId('score-me')).toHaveText(String(me));
      await expect(page.getByTestId('score-opp')).toHaveText(String(rival));
      if (idx === 4) break;
      await page.getByTestId('btn-next-hand').click();
      await expect(page.getByTestId('showdown-overlay')).toBeHidden();
      const recovery = page.getByTestId('my-arcana-refill');
      await expect(recovery).toHaveText(idx === 0 ? 'Início 4 +1' : 'Início 5 +0');
      await expect(page.getByTestId('btn-concentrate')).toContainText('Arcana no máximo');
      await expect(page.getByTestId('priority-horizon-rail')).toBeVisible();
      if (idx === 0) {
        await page.reload();
        await expect(recovery).toHaveText('Início 4 +1');
        expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
        if (process.env.P02_CAPTURE_DIR) {
          await page.screenshot({ path: `${process.env.P02_CAPTURE_DIR}/recuperacao-sem-movimento.png` });
        }
      }
    }
    await expect(page.getByTestId('showdown-title')).toHaveText('Você venceu o duelo');
    await expect(page.getByTestId('btn-next-hand')).toHaveCount(0);
    await testInfo.attach('duração observada — sem movimento, ações automatizadas', {
      body: JSON.stringify({ seed: 40, hands: 5, seconds: (performance.now() - started) / 1000 }),
      contentType: 'application/json',
    });
    if (process.env.P02_CAPTURE_DIR) {
      await page.screenshot({ path: `${process.env.P02_CAPTURE_DIR}/virada-3-2.png` });
    }
  } finally {
    await post(request, '/api/settings', { animation_speed: 'normal', reduced_motion: false });
  }
});
