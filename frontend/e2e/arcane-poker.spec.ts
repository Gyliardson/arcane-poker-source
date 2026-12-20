import { expect, test, type Locator, type Page } from '@playwright/test';

async function safeClickIfReady(loc: Locator): Promise<boolean> {
  try {
    if ((await loc.isVisible()) && (await loc.isEnabled({ timeout: 250 }))) {
      await loc.click({ timeout: 4000 });
      return true;
    }
  } catch {
    // Element transitioned while clicking; caller will re-read live state
  }
  return false;
}

async function waitForMatchApiIdle(page: Page) {
  await page.waitForTimeout(160);
}

async function completeInitialDraft(page: Page) {
  const draft = page.getByTestId('draft-screen');
  const choices = draft.getByRole('button', { name: 'Escolher poder' });
  for (let step = 1; step <= 3; step++) {
    await expect(draft.getByText(`Escolha ${step} de 3`, { exact: true })).toBeVisible();
    await expect(choices).toHaveCount(3);
    await choices.first().click();
  }
}

async function playSingleMatchThroughUI(page: Page, tryUsePowerFirst = false, advancePlayback = false) {
  let usedPower = false;
  let guard = 0;

  while (guard < 160) {
    guard += 1;

    // Exit as soon as we left the game table (moved to reward/equip/run-end)
    const onTable = await page.getByTestId('game-table').isVisible().catch(() => false);
    if (!onTable) {
      return;
    }

    if (advancePlayback && await safeClickIfReady(page.getByTestId('btn-skip-playback'))) continue;

    // 1. Showdown: Continue After Match
    const continueBtn = page.getByTestId('btn-continue-after-match');
    if (await safeClickIfReady(continueBtn)) {
      await page.waitForSelector('[data-testid="game-table"]', { state: 'detached', timeout: 10000 }).catch(() => {});
      return;
    }

    // 2. Showdown: Next Hand
    const nextHandBtn = page.getByTestId('btn-next-hand');
    if (await safeClickIfReady(nextHandBtn)) {
      await page.waitForSelector('[data-testid="showdown-overlay"]', { state: 'detached', timeout: 8000 }).catch(() => {});
      await waitForMatchApiIdle(page);
      continue;
    }

    // 3. Escolha Arcana modal
    if (await page.getByTestId('modal-escolha-arcana').isVisible().catch(() => false)) {
      await safeClickIfReady(page.getByTestId('escolha-drawn-0'));
      await page.waitForTimeout(80);
      await safeClickIfReady(page.getByTestId('escolha-replace-0'));
      await waitForMatchApiIdle(page);
      continue;
    }

    // 4. Oráculo modal
    if (await page.getByTestId('modal-oraculo').isVisible().catch(() => false)) {
      await safeClickIfReady(page.getByTestId('oraculo-keep'));
      await waitForMatchApiIdle(page);
      continue;
    }

    // 5. Reaction banner
    if (await page.getByTestId('reaction-banner').isVisible().catch(() => false)) {
      const reacted = await safeClickIfReady(page.getByTestId('btn-react-power'));
      if (!reacted) {
        await safeClickIfReady(page.getByTestId('btn-react-pass'));
      }
      await waitForMatchApiIdle(page);
      continue;
    }

    // 6. Targeting banner already active -> click first selectable target card
    if (await page.getByTestId('targeting-banner').isVisible().catch(() => false)) {
      await safeClickIfReady(page.locator('.playing-card.selectable').first());
      await waitForMatchApiIdle(page);
      continue;
    }

    // 7. Activate one available power to exercise power UI flow
    if (tryUsePowerFirst && !usedPower) {
      const enabledPowers = page.locator('[data-testid="powers-dock"] button:not([disabled])');
      const count = await enabledPowers.count();
      if (count > 0) {
        if (await safeClickIfReady(enabledPowers.first())) {
          usedPower = true;
          await waitForMatchApiIdle(page);
          continue;
        }
      }
    }

    // 8. Normal Pass
    if (await safeClickIfReady(page.getByTestId('btn-pass'))) {
      await waitForMatchApiIdle(page);
      continue;
    }

    await page.waitForTimeout(120);
  }
  throw new Error('Match did not finish within 160 UI cycles');
}

test.describe('Arcane Poker — Fluxo E2E Real (Frontend + Backend)', () => {
  test('1. Menu, Códice, Configurações, Nova Run, Draft, Duelo com Poderes, Reload/Retomada e Recompensa', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();

    // Open Codex & verify 12 powers catalog is rendered
    await page.getByTestId('btn-open-codex').click();
    await expect(page.getByTestId('codex-modal')).toBeVisible();
    await expect(page.getByTestId('codex-modal')).toContainText('Transmutação');
    await expect(page.getByTestId('codex-modal')).toContainText('Âncora');
    await page.getByRole('button', { name: /Fechar/i }).click();

    // Open Settings and select Fast animations, verify Reduced Motion class toggle too
    await page.getByTestId('btn-open-settings').click();
    await expect(page.getByTestId('settings-modal')).toBeVisible();
    await page.getByRole('button', { name: 'Movimento Reduzido' }).click();
    await expect(page.locator('.speed-reduced')).toBeVisible();
    await page.getByRole('button', { name: 'Rápida' }).click();
    await expect(page.locator('.speed-fast')).toBeVisible();
    await page.getByRole('button', { name: /Fechar/i }).click();

    // Start deterministic seeded run via Historical Archive & Dev modal
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('input-run-seed').fill('202601');
    await page.getByTestId('btn-new-run').click();

    // Complete 3-stage Initial Draft
    await completeInitialDraft(page);

    // Equip screen & enemy scouting dossier
    await expect(page.getByTestId('equip-screen')).toBeVisible();
    await expect(page.getByTestId('enemy-dossier')).toBeVisible();
    await page.getByTestId('btn-start-match').click();

    // Game table active
    await expect(page.getByTestId('game-table')).toBeVisible();
    await expect(page.getByTestId('player-hand')).toBeVisible();
    await expect(page.getByTestId('community-cards')).toBeVisible();
    await expect(page.getByTestId('ai-policy-badge')).toBeVisible();

    // Verify clean single-row topbar, zero horizontal overflow, and full visibility at 1280x720
    await page.setViewportSize({ width: 1280, height: 720 });
    const layoutMetrics = await page.evaluate(() => {
      const topbar = document.querySelector('[data-testid="run-topbar"]')?.getBoundingClientRect();
      const dock = document.querySelector('[data-testid="powers-dock"]')?.getBoundingClientRect();
      return {
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        topbarH: topbar ? topbar.height : 999,
        dockBottom: dock ? dock.bottom : 9999,
      };
    });
    expect(layoutMetrics.scrollW).toBeLessThanOrEqual(layoutMetrics.clientW);
    expect(layoutMetrics.topbarH).toBeLessThanOrEqual(56);
    expect(layoutMetrics.dockBottom).toBeLessThanOrEqual(720);
    await page.setViewportSize({ width: 1366, height: 820 });

    // Verify zero emojis in rendered DOM text (allowing only standard card suits ♣♦♥♠ in card labels)
    const straySymbols = await page.evaluate(() => {
      const txt = document.body.innerText.replace(/[♣♦♥♠]/g, '');
      return txt.match(/[\u2600-\u27BF\u{1F300}-\u{1FAFF}]/gu) || [];
    });
    expect(straySymbols).toEqual([]);

    // Verify all rendered pixel-art sprite assets loaded cleanly (naturalWidth > 0, zero broken images)
    const spriteHealth = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('img'));
      const broken = imgs.filter((im) => !im.complete || im.naturalWidth === 0).map((im) => im.src);
      return { total: imgs.length, broken };
    });
    expect(spriteHealth.total).toBeGreaterThanOrEqual(15);
    expect(spriteHealth.broken).toEqual([]);

    // Exercise Concentrate (+1 Arcana) when legal
    const concBtn = page.getByTestId('btn-concentrate');
    if (await concBtn.isEnabled()) {
      await concBtn.click();
      await waitForMatchApiIdle(page);
    }

    // Reload browser mid-match to prove persistent resume via Menu -> Arquivo & Dev -> Continuar Run!
    await page.reload();
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await page.getByTestId('btn-open-dev-hub').click();
    await expect(page.getByTestId('btn-continue-run')).toBeVisible();
    await page.getByTestId('btn-continue-run').click();
    await expect(page.getByTestId('game-table')).toBeVisible();

    // Play Encounter 1 exercising a power & completing the match
    await playSingleMatchThroughUI(page, true);

    // Must land on Reward screen
    await expect(page.getByTestId('reward-screen')).toBeVisible();
    // Reroll once and claim first offered power
    await page.getByTestId('btn-reroll-reward').click();
    await page.waitForTimeout(120);
    const rewardOpts = page.locator('[data-testid^="reward-option-"]');
    await expect(rewardOpts).toHaveCount(3);
    await rewardOpts.first().click();

    // Advance to Encounter 2 Equip screen!
    await expect(page.getByTestId('equip-screen')).toBeVisible();
    await expect(page.getByTestId('equip-screen')).toContainText('Encontro 2');
  });

  test('2. Run completa do início ao encerramento (Vitória ou Derrota) + Laboratório de IA', async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000);
    // Use the same fast playback as the preceding flow when this test runs on its own.
    const settings = await request.post('/api/settings', {
      data: { animation_speed: 'fast', reduced_motion: false },
    });
    expect(settings.ok()).toBe(true);
    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await expect(page.locator('.speed-fast')).toBeVisible();

    // Inspect AI Lab & run real on-demand paired evaluation
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('btn-open-ailab').click();
    await expect(page.getByTestId('ai-lab-screen')).toBeVisible();
    await page.getByTestId('btn-run-live-eval').click();
    await expect(page.getByTestId('live-eval-result')).toBeVisible({ timeout: 25_000 });
    await page.getByTestId('btn-ailab-back').click();

    // Start fresh seeded run and play all the way to Run End (Victory or Defeat)
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('input-run-seed').fill('77777');
    await page.getByTestId('btn-new-run').click();

    await completeInitialDraft(page);

    let loopGuard = 0;
    while (loopGuard < 30) {
      loopGuard += 1;

      if (await page.getByTestId('run-end-screen').isVisible().catch(() => false)) {
        break;
      }

      if (await page.getByTestId('equip-screen').isVisible().catch(() => false)) {
        await page.getByTestId('btn-start-match').click();
        await expect(page.getByTestId('game-table')).toBeVisible();
        await playSingleMatchThroughUI(page, true, true);
        continue;
      }

      if (await page.getByTestId('reward-screen').isVisible().catch(() => false)) {
        await page.locator('[data-testid^="reward-option-"]').first().click();
        await page.waitForTimeout(120);
        if (await page.getByTestId('modal-replace-grimoire').isVisible().catch(() => false)) {
          await page.locator('[data-testid^="replace-existing-"]').first().click();
          await page.waitForTimeout(120);
        }
        continue;
      }

      const eventScreen = page.getByTestId('event-screen');
      if (await eventScreen.isVisible()) {
        const choice = eventScreen.locator('button[data-testid^="event-choice-"]:enabled').first();
        await safeClickIfReady(choice);
        await page.waitForTimeout(120);
        continue;
      }

      await page.waitForTimeout(120);
    }

    await expect(page.getByTestId('run-end-screen')).toBeVisible();
    await expect(page.getByTestId('run-end-title')).toBeVisible();
  });
});
