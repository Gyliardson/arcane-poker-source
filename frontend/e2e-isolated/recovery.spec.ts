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
