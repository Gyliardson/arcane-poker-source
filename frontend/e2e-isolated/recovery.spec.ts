import { expect, test } from '@playwright/test';

test('a lost response resumes the committed journey and a separate browser has its own game', async ({ page, browser }) => {
  await page.goto('/');
  await expect(page.getByTestId('btn-play-expedition')).toBeVisible();
  await expect(page.getByTestId('btn-open-dev-hub')).toHaveCount(0);
  await page.getByTestId('btn-play-expedition').click();
  await expect(page.getByTestId('journey-core-screen')).toBeVisible();

  let commands = 0;
  await page.route('**/api/journey/starter/core', async (route) => {
    commands += 1;
    const committed = await route.fetch();
    expect(committed.status()).toBe(200);
    await route.abort();
  });
  await page.locator('[data-testid^="btn-pick-core-"]').first().click();
  await expect(page.getByTestId('connection-error')).toBeVisible();
  await page.getByRole('button', { name: 'Tentar novamente' }).click();
  await expect(page.getByTestId('journey-draft-screen')).toBeVisible();
  expect(commands).toBe(1);

  const second = await browser.newContext();
  try {
    const visitor = await second.newPage();
    await visitor.goto(new URL('/?view=expedition', page.url()).href);
    await expect(visitor.getByTestId('journey-core-screen')).toBeVisible();
    await expect(page.getByTestId('journey-draft-screen')).toBeVisible();
  } finally {
    await second.close();
  }
});

test('the independent duel uses its official setup and resumes without development controls', async ({ page }) => {
  await page.goto('/?view=grimoire');
  const setup = page.getByTestId('grimoire-setup');
  await expect(setup).toBeVisible();
  await expect(setup.getByLabel('Reprodução aberta')).toHaveCount(0);
  await setup.getByRole('button', { name: 'Iniciar duelo' }).click();
  await expect(page.getByTestId('powers-dock').locator('.power-card')).toHaveCount(4);
  await page.reload();
  await expect(page.getByTestId('powers-dock').locator('.power-card')).toHaveCount(4);
  await expect(page.getByTestId('priority-horizon-rail')).toHaveCount(1);
});

test('unreadable journey needs explicit replacement in reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  let writes = 0;
  await page.route('**/api/journey/session?mode=chronicle', async (route) => {
    const response = await route.fetch();
    const session = await response.json();
    await route.fulfill({ response, json: { ...session, snapshot_issue: 'incompatible_snapshot' } });
  });
  await page.route('**/api/journey/new', async (route) => {
    writes++;
    expect(route.request().postDataJSON()).toEqual({ mode: 'chronicle', replace_unreadable: true });
    expect(route.request().headers()['if-match']).toBeTruthy();
    await route.continue();
  });

  await page.goto('/?view=chronicle');
  await expect(page.getByRole('heading', { name: 'Progresso indisponível' })).toBeVisible();
  await expect(page.getByText('Este progresso foi salvo em uma versão incompatível.', { exact: false })).toBeVisible();
  expect(writes).toBe(0);
  await page.getByRole('button', { name: 'Voltar ao menu' }).click();
  await expect(page.getByTestId('btn-play-expedition')).toBeVisible();
  expect(writes).toBe(0);
  await page.getByTestId('btn-play-chronicle').click();
  await page.getByRole('button', { name: 'Substituir jornada' }).click();
  await expect(page.getByTestId('journey-core-screen')).toBeVisible();
  expect(writes).toBe(1);
});

test('unreadable duel keeps the formation catalog and requires explicit replacement', async ({ page }) => {
  let writes = 0;
  await page.route('**/api/grimoire/session', async (route) => {
    const response = await route.fetch();
    const session = await response.json();
    await route.fulfill({ response, json: { ...session, snapshot_issue: 'corrupt_snapshot' } });
  });
  await page.route('**/api/grimoire/start', async (route) => {
    writes++;
    expect(route.request().postDataJSON().replace_unreadable).toBe(true);
    expect(route.request().headers()['if-match']).toBeTruthy();
    await route.continue();
  });

  await page.goto('/?view=grimoire');
  const setup = page.getByTestId('grimoire-setup');
  await expect(setup.getByText('Os dados deste progresso não puderam ser lidos.', { exact: false })).toBeVisible();
  await expect(setup.getByRole('group', { name: 'Rival' })).toBeVisible();
  expect(writes).toBe(0);
  await setup.getByRole('button', { name: 'Substituir duelo' }).click();
  await expect(page.getByTestId('powers-dock').locator('.power-card')).toHaveCount(4);
  expect(writes).toBe(1);
});
