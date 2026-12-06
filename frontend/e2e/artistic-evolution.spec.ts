import { expect, test, type Page } from '@playwright/test';

const API_BASE = process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015';

async function apiPost(endpoint: string, body: Record<string, unknown> = {}) {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`POST ${endpoint} failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function waitIdle(page: Page) {
  await page.waitForTimeout(220);
  for (let i = 0; i < 48; i++) {
    const skip = page.getByTestId('btn-skip-playback');
    if (await skip.isVisible().catch(() => false)) {
      await skip.click({ timeout: 500 }).catch(() => {});
      await page.waitForTimeout(160);
      continue;
    }
    const showdown = await page.getByTestId('showdown-overlay').isVisible().catch(() => false);
    const reactBanner = await page.getByTestId('reaction-banner').isVisible().catch(() => false);
    const passEnabled = await page.getByTestId('btn-pass').isEnabled().catch(() => false);
    if (showdown || reactBanner || passEnabled) {
      await page.waitForTimeout(180);
      if (!(await skip.isVisible().catch(() => false))) break;
    }
    await page.waitForTimeout(160);
  }
}

test.describe('Arcane Poker P01.2 — Consolidação Principal, Evolução Artística, Carta Selada e Showdown 2+3', () => {
  test.beforeAll(async () => {
    await apiPost('/api/settings', {
      animation_speed: 'fast',
      reduced_motion: false,
      reading_pace: 'comfortable',
    });
  });

  test.afterAll(async () => {
    await apiPost('/api/settings', {
      animation_speed: 'normal',
      reduced_motion: false,
      reading_pace: 'comfortable',
    });
  });

  test('1. Menu Principal consolida Duelo Arcano e separa Laboratório de Variantes sem quebrar 3 ações secundárias', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 820 });
    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();

    await expect(page.getByTestId('btn-play-expedition')).toBeVisible();
    await expect(page.getByTestId('btn-play-chronicle')).toBeVisible();
    await expect(page.getByTestId('btn-play-grimoire')).toBeVisible();
    await expect(page.getByTestId('btn-open-strategic-lab')).toHaveCount(0);

    // Preserves 3-button secondary row alignment invariant
    const secondaryBtns = page.locator('[data-testid="menu-secondary-actions"] button');
    await expect(secondaryBtns).toHaveCount(3);

    // Open separated Dev/Archive hub for legacy Classic & Controle P02
    await page.getByTestId('btn-open-dev-hub').click();
    await expect(page.getByTestId('dev-archive-modal')).toBeVisible();
    await expect(page.getByTestId('btn-play-main-duel')).toBeVisible();
    await expect(page.getByTestId('btn-new-run')).toBeVisible();
    await expect(page.getByTestId('btn-open-strategic-lab')).toBeVisible();

    // Enters clean consolidated main duel experience
    await page.getByTestId('btn-play-main-duel').click();
    await expect(page.getByTestId('main-duel-screen')).toBeVisible();
    await expect(page.getByTestId('duel-topbar')).toBeVisible();

    // Clean topbar must NEVER expose hypothesis-comparison Lab chrome
    await expect(page.getByTestId('lab-topbar')).toHaveCount(0);
    await expect(page.getByTestId('lab-variant-pills')).toHaveCount(0);
    await expect(page.getByTestId('btn-lab-telemetry')).toHaveCount(0);

    // Main player-facing controls exist
    await expect(page.getByTestId('btn-duel-grimoire')).toBeVisible();
    await expect(page.getByTestId('btn-duel-rules')).toBeVisible();
    await expect(page.getByTestId('btn-duel-new')).toBeVisible();

    // Grimoire modal allows picking 3 powers cleanly without variant/hypothesis toggles
    await page.getByTestId('btn-duel-grimoire').click();
    await expect(page.getByTestId('duel-setup-modal')).toBeVisible();
    await expect(page.getByTestId('toggle-single-use-powers')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('duel-setup-modal')).toBeHidden();
  });

  test('2. Experiência principal 5F/6C: Carta Selada abre na Convergência sem poluição permanente e Showdown 2+3 exibe receitas', async ({
    page,
  }) => {
    await apiPost('/api/duel/start', {
      seed: 6247496,
      p0_powers: ['pressagio', 'transmutacao', 'escudo_arcano'],
      opponent_archetype: 'calculista',
    });

    await page.setViewportSize({ width: 1366, height: 820 });
    await page.goto('/?view=duel');
    await expect(page.getByTestId('main-duel-screen')).toBeVisible();
    await waitIdle(page);

    // Despertar: 5-phase Astrolabe rendered, Sealed Cards present & hidden
    await expect(page.locator('.phase-pill')).toHaveCount(5);
    await expect(page.getByTestId('my-card-2')).toHaveAttribute(
      'aria-label',
      'Carta Selada, face desconhecida',
    );
    await expect(page.getByTestId('opp-card-2')).toHaveAttribute(
      'aria-label',
      'Carta Selada, face desconhecida',
    );
    // Clean spell plates replace legacy stacks of 5 grey phase chips
    await expect(page.locator('.powers-dock .phase-constellation')).toHaveCount(3);
    await expect(page.locator('.powers-dock .phase-chip')).toHaveCount(0);

    // Single primary priority indicator invariant
    const priorityTexts = await page.locator('.poker-arena [data-testid="priority-horizon-rail"]').count();
    expect(priorityTexts).toBe(1);

    // Advance cleanly through all 5 phases to Showdown while checking Convergência + Destino
    let sawConvergenciaOpened = false;
    let sawDestino = false;
    for (let step = 0; step < 18; step++) {
      if (await page.getByTestId('showdown-overlay').isVisible().catch(() => false)) break;

      const activePhase = ((await page.locator('.phase-pill.active').first().textContent().catch(() => '')) || '').trim();
      if (activePhase.includes('Convergência')) {
        sawConvergenciaOpened = true;
        // Player's 3rd card is revealed cleanly; opponent's 3rd card stays strictly hidden
        await expect(page.getByTestId('my-card-2')).toHaveAttribute(
          'aria-label',
          /^(?:[2-9]|10|Valete|Dama|Rei|Ás) de (?:paus|ouros|copas|espadas)$/,
        );
        await expect(page.getByTestId('opp-card-2')).toHaveAttribute('aria-label', 'Carta oculta');
        // No permanent cluttering "3ª aberta" badge
        await expect(page.getByTestId('my-card-2')).not.toContainText('3ª aberta');
      }
      if (activePhase.includes('Destino')) {
        sawDestino = true;
        await expect(page.locator('.community-cards .playing-card')).toHaveCount(6);
      }

      if (await page.getByTestId('reaction-banner').isVisible().catch(() => false)) {
        await page.getByTestId('btn-react-pass').click();
        await waitIdle(page);
        continue;
      }
      if (await page.getByTestId('btn-pass').isEnabled().catch(() => false)) {
        await page.getByTestId('btn-pass').click();
        await waitIdle(page);
      } else {
        await waitIdle(page);
      }
    }

    expect(sawConvergenciaOpened).toBe(true);
    expect(sawDestino).toBe(true);

    // Showdown 2+3 Tribunal verifies both composition recipes and official verdict
    await expect(page.getByTestId('showdown-overlay')).toBeVisible();
    await expect(page.getByTestId('showdown-explanation')).toContainText('Regra 2+3');
    for (const seat of ['me', 'opp']) {
      await expect(page.locator(`.sp-c-seat-lane.${seat} [data-used="true"]`)).toHaveCount(2);
    }
    const community = page.getByTestId('showdown-community');
    await expect(community.locator('.playing-card')).toHaveCount(6);
    await expect(community.locator('[data-used-by-me="true"]')).toHaveCount(3);
    await expect(community.locator('[data-used-by-rival="true"]')).toHaveCount(3);
  });

  test('3. Responsividade (4 resoluções) e Movimento Reduzido (0 animações) no Duelo Arcano 5F/6C', async ({
    page,
  }) => {
    await apiPost('/api/duel/start', {
      seed: 6247496,
      p0_powers: ['pressagio', 'transmutacao', 'escudo_arcano'],
      opponent_archetype: 'calculista',
    });

    await page.goto('/?view=duel');
    await expect(page.getByTestId('main-duel-screen')).toBeVisible();
    await waitIdle(page);

    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1366, height: 820 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(140);
      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const dock = document.querySelector('.powers-dock');
        return {
          overflowX: doc.scrollWidth - doc.clientWidth,
          dockBottom: dock ? Math.round(dock.getBoundingClientRect().bottom) : 0,
        };
      });
      expect(metrics.overflowX, `horizontal overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
      if (vp.width >= 1280) {
        expect(metrics.dockBottom, `dock bottom fits viewport at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(
          vp.height,
        );
      }
    }

    // Reduced motion check: strictly 0 running CSS animations + PriorityHorizonRail visible
    await apiPost('/api/settings', {
      animation_speed: 'reduced',
      reduced_motion: true,
      reading_pace: 'comfortable',
    });
    await page.setViewportSize({ width: 1366, height: 820 });
    await page.reload();
    await expect(page.getByTestId('main-duel-screen')).toBeVisible();
    await page.waitForTimeout(180);

    const runningAnims = await page.evaluate(() =>
      document.getAnimations ? document.getAnimations().filter((a) => a.playState === 'running').length : 0,
    );
    expect(runningAnims).toBe(0);
    await expect(page.getByTestId('priority-horizon-rail')).toBeVisible();
  });
});
