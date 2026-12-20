import { errors, expect, test, type Locator } from '@playwright/test';

test.use({ actionTimeout: 12_000 });

test.afterEach(async ({ request }) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'normal', reduced_motion: false, muted: false },
    timeout: 5_000,
  })).toBeOK();
});

async function clickEnabledButton(target: Locator): Promise<boolean> {
  const enabledButton = target.and(target.page().locator('button:enabled'));
  if (!(await enabledButton.isVisible())) return false;
  try {
    await enabledButton.click({ timeout: 4_000 });
    return true;
  } catch (error) {
    if (!(error instanceof errors.TimeoutError)) throw error;
    return false;
  }
}

test('procedural expedition: starter draft, map travel, optional challenge, duel adaptation, rewards & 4 viewports', async ({ page, request }) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
  })).toBeOK();
  await expect(await request.post('/api/journey/new', { data: { seed: 1042, mode: 'expedition' } })).toBeOK();

  await test.step('Play an optional expedition challenge and claim the duel reward', async () => {
    await page.setViewportSize({ width: 1366, height: 820 });
    await page.goto('/');
    await expect(page.getByTestId('btn-play-expedition')).toBeVisible();
    await page.getByTestId('btn-play-expedition').click();

    // 1. Starter Core selection (Step 1 of 4)
    await expect(page.getByTestId('journey-core-screen')).toBeVisible();
    await expect(page.getByTestId('journey-topbar')).toBeVisible();
    await page.locator('[data-testid^="btn-pick-core-"]').first().click();

    // 2. Three Guided Draft picks (Steps 2-4 of 4)
    for (let step = 0; step < 3; step++) {
      await expect(page.getByTestId('journey-draft-screen')).toBeVisible();
      await page.locator('[data-testid^="btn-pick-starter-power-"]').first().click();
    }

    // 3. Cartographic Map Screen (4 viewports & Reduced Motion)
    await expect(page.getByTestId('journey-map-screen')).toBeVisible();
    await expect(page.getByTestId('arcane-map-canvas')).toBeVisible();
    await expect(page.getByTestId('journey-fragments')).toContainText('40');

    for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768]]) {
      await page.setViewportSize({ width, height });
      const sw = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(sw).toBeLessThanOrEqual(width);
    }
    expect(
      await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length),
    ).toBe(0);
    await page.setViewportSize({ width: 1366, height: 820 });

    // Pick an available Duel node on the map (or advance through Layer 0 prep/event to a Duel)
    const availDuel = page.locator('.map-node-btn.status-available[data-node-kind="duel"]').first();
    if (await availDuel.count()) {
      await availDuel.click();
    }
    await page.getByTestId('btn-map-travel').click();

    const eventScreen = page.getByTestId('journey-event-screen');
    const prepScreen = page.getByTestId('journey-prep-screen');
    await expect(eventScreen.or(prepScreen).first()).toBeVisible();
    if (await eventScreen.isVisible()) {
      await eventScreen.locator('[data-testid^="btn-choose-event-"]:enabled').first().click();
      await expect(page.getByTestId('journey-map-screen')).toBeVisible();
      await page.locator('.map-node-btn.status-available[data-node-kind="duel"]').first().click();
      await page.getByTestId('btn-map-travel').click();
    }

    // 4. Prep screen with 6-slot grimoire + Wager contract + Start Duel
    await expect(prepScreen).toBeVisible();
    await expect(page.locator('[data-testid^="grimoire-slot-"]')).toHaveCount(6);
    const challenge = page.getByTestId('btn-wager-aposta_duelista');
    await expect(challenge).toContainText('Vença sem ceder ponto ao rival');
    await challenge.click();
    await page.getByTestId('btn-journey-start-duel').click();

    // 5. Inside Duel 1 (GameTable with P03 5-phase + Showdown adaptation)
    await expect(page.getByTestId('game-table')).toBeVisible();
    await expect(page.getByTestId('journey-fragments')).toContainText('40');

    const verdict = page.getByTestId('showdown-overlay');
    const continueBtn = verdict.getByTestId('btn-continue-after-match');
    const nextHand = verdict.getByTestId('btn-next-hand');
    const reserve = verdict.getByTestId('grimoire-adaptation-panel').locator('[data-testid^="adapt-reserve-"]').first();
    const reactPass = page.getByTestId('btn-react-pass');
    const passBtn = page.getByTestId('btn-pass');
    const rewardScreen = page.getByTestId('journey-reward-screen');
    let selectedReserve = false;

    for (let guard = 0; guard < 96; guard++) {
      const enabled = page.locator('button:enabled');
      await expect(rewardScreen.or(continueBtn.or(nextHand).or(reactPass).or(passBtn).and(enabled)).first()).toBeVisible();
      if (await rewardScreen.isVisible()) break;
      if (await verdict.isVisible()) {
        if (await clickEnabledButton(continueBtn)) break;
        if (!selectedReserve) selectedReserve = await clickEnabledButton(reserve);
        if (await clickEnabledButton(nextHand)) selectedReserve = false;
      } else if (!(await clickEnabledButton(reactPass))) {
        await clickEnabledButton(passBtn);
      }
    }

    // 6. Post-duel Multi-axis Reward Screen -> returns cleanly to Map
    await expect(rewardScreen).toBeVisible();
    const rewardClaim = page.locator('[data-testid^="btn-claim-branch-"], [data-testid^="btn-claim-reward-"]').first();
    await rewardClaim.click();

    await expect(page.getByTestId('journey-map-screen')).toBeVisible();
    await expect(page.locator('.map-node-btn.status-completed')).toHaveCount(1);
    await expect(page.locator('.map-node-btn.status-available').first()).toBeVisible();
  });
});
