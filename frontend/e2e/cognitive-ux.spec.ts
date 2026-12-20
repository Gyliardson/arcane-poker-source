import { expect, test, type Page } from '@playwright/test';

const API_BASE = process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015';

async function apiPost(path: string, body: Record<string, unknown> = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`POST ${path} failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return data;
}

async function startOwnerPlaytestScenario(
  page: Page,
  options: {
    speed?: 'normal' | 'fast' | 'reduced';
    readingProfile?: 'moderate' | 'comfortable' | 'deliberate';
  } = {},
) {
  const speed = options.speed ?? 'normal';
  const readingProfile = options.readingProfile ?? 'comfortable';

  await apiPost('/api/settings', {
    animation_speed: speed,
    reduced_motion: speed === 'reduced',
    ai_policy_mode: 'heuristic_fallback',
  });

  await page.goto(`/?reading=${readingProfile}`);
  await page.getByTestId('btn-open-dev-hub').click();
  await page.getByTestId('input-run-seed').fill('6247496');
  await page.getByTestId('btn-new-run').click();
  await expect(page.getByTestId('draft-screen')).toBeVisible();

  for (const pid of ['transmutacao', 'olho_arcano', 'espelho']) {
    await page.getByTestId(`draft-option-${pid}`).click();
    await page.waitForTimeout(80);
  }
  await expect(page.getByTestId('equip-screen')).toBeVisible();
  await page.getByTestId('btn-start-match').click();
  await expect(page.getByTestId('game-table')).toBeVisible();
  await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 6000 });
}

test.describe('Arcane Poker v0.5.3 — Cognitive UX, Reading Time & Information Architecture', () => {
  test('Passar entrega a prioridade junto do controle após a fase e a revelação', async ({ page, request }) => {
    await expect(await request.post('/api/settings', {
      data: { animation_speed: 'normal', reduced_motion: false, muted: false },
    })).toBeOK();
    await expect(await request.post('/api/grimoire/start', {
      data: {
        seed: 40,
        open_reproduction: true,
        opponent_policy_id: 'passive',
        p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
      },
    })).toBeOK();

    await page.goto('/');
    await page.getByTestId('btn-play-grimoire').click();
    const pass = page.getByTestId('btn-pass');
    const proceedAfterPass = async () => {
      await pass.click();
      await expect(page.getByTestId('btn-skip-playback')).toBeVisible();
      await expect(pass).toBeEnabled({ timeout: 20_000 });
    };
    const handoffCount = () => page.evaluate(() =>
      (window as any).__arcaneAudio.getState().playedLog.filter((record: { cue: string }) => record.cue === 'turn_yours').length,
    );
    await proceedAfterPass();
    await expect.poll(handoffCount).toBeGreaterThan(0);
    await page.evaluate(() => {
      (window as any).__arcaneCognitiveTelemetry.clear();
      (window as any).__arcaneAudio.clearLog();
    });

    await proceedAfterPass();
    const exposedBeats = await page.evaluate(() =>
      (window as any).__arcaneCognitiveTelemetry.getRecords().map(
        ({ beatPhase, eventKind }: { beatPhase: string; eventKind: string }) => ({ beatPhase, eventKind }),
      ),
    );
    expect(exposedBeats).toContainEqual(expect.objectContaining({ eventKind: 'phase_advance' }));
    expect(exposedBeats).toContainEqual(expect.objectContaining({ eventKind: 'sealed_reveal' }));
    expect(exposedBeats).not.toContainEqual(expect.objectContaining({ beatPhase: 'turn_to_me' }));
    await expect(page.getByTestId('priority-horizon-rail')).toHaveCount(1);
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');
    await expect.poll(handoffCount).toBe(1);
  });

  test('1. Cenário real do vídeo (Seed #6247496): fonte única de prioridade, zero jargão interno e exposição legível instrumentada', async ({
    page,
  }) => {
    await startOwnerPlaytestScenario(page, { speed: 'normal', readingProfile: 'comfortable' });

    // Aguarda cerimônia inicial do Flop concluir para inspecionar mesa em repouso
    await page.waitForTimeout(2400);

    // Em repouso: apenas UMA ocorrência textual de "Sua Vez" na arena e zero badges duplicados
    const idleCheck = await page.evaluate(() => {
      const arena = document.querySelector('.poker-arena');
      const txt = arena?.textContent || '';
      const suaVezMatches = txt.match(/Sua Vez/gi) || [];
      return {
        suaVezCount: suaVezMatches.length,
        turnChipCount: document.querySelectorAll('[data-testid="turn-status-chip"]').length,
        oppBeaconCount: document.querySelectorAll('[data-testid="opp-active-beacon"]').length,
        myBeaconCount: document.querySelectorAll('[data-testid="my-active-beacon"]').length,
        deckNoticeCount: document.querySelectorAll('[data-testid="deck-notice-pill"]').length,
        railText: document.querySelector('[data-testid="priority-horizon-rail"]')?.textContent?.trim() || '',
      };
    });
    expect(idleCheck.suaVezCount).toBe(1);
    expect(idleCheck.turnChipCount).toBe(0);
    expect(idleCheck.oppBeaconCount).toBe(0);
    expect(idleCheck.myBeaconCount).toBe(0);
    expect(idleCheck.deckNoticeCount).toBe(0);
    expect(idleCheck.railText).toContain('Sua Vez');

    // Limpa telemetria antes da jogada crítica do vídeo (Olho Arcano na carta #1 de Vespera -> Presságio + Concentrar -> Turn 6♠ -> Transmutação)
    await page.evaluate(() => (window as any).__arcaneCognitiveTelemetry?.clear?.());

    // Captura posição vertical das cartas comunitárias e do dock para garantir 0 layout shift
    const beforeBoxes = await page.evaluate(() => ({
      boardY: Math.round(document.querySelector('[data-testid="community-cards"]')?.getBoundingClientRect().top || 0),
      dockY: Math.round(document.querySelector('[data-testid="powers-dock"]')?.getBoundingClientRect().top || 0),
    }));

    await page.getByTestId('power-btn-olho_arcano').click();
    await page.getByTestId('opp-card-0').click();

    const forbiddenPattern =
      /Transição da Mesa|Prioridade transferida|2ª ação na fase|Nova ação|observou o topo|Ação atual:/i;
    let sawForbiddenText = false;
    let maxRedundantElements = 0;
    let maxBoardShiftPx = 0;
    let maxDockShiftPx = 0;
    let sawNaturalPressagio = false;
    let sawTurnCeremony = false;

    for (let i = 0; i < 240; i++) {
      const snap = await page.evaluate(() => {
        const arena = document.querySelector('.poker-arena');
        const txt = arena?.textContent || '';
        const redundant = document.querySelectorAll(
          '[data-testid="turn-status-chip"], [data-testid="opp-active-beacon"], [data-testid="my-active-beacon"], [data-testid="deck-notice-pill"], .opp-action-bubble',
        ).length;
        const calloutTxt = document.querySelector('[data-testid="arcane-event-pill"]')?.textContent || '';
        const ceremonyTxt = document.querySelector('[data-testid="phase-transition-banner"]')?.textContent || '';
        const boardY = Math.round(document.querySelector('[data-testid="community-cards"]')?.getBoundingClientRect().top || 0);
        const dockY = Math.round(document.querySelector('[data-testid="powers-dock"]')?.getBoundingClientRect().top || 0);
        const playing = Boolean(document.querySelector('[data-testid="btn-skip-playback"]'));
        return { txt, redundant, calloutTxt, ceremonyTxt, boardY, dockY, playing };
      });

      if (forbiddenPattern.test(snap.txt)) sawForbiddenText = true;
      maxRedundantElements = Math.max(maxRedundantElements, snap.redundant);
      maxBoardShiftPx = Math.max(maxBoardShiftPx, Math.abs(snap.boardY - beforeBoxes.boardY));
      maxDockShiftPx = Math.max(maxDockShiftPx, Math.abs(snap.dockY - beforeBoxes.dockY));
      if (snap.calloutTxt.includes('Vespera usou Presságio.')) sawNaturalPressagio = true;
      if (snap.ceremonyTxt.includes('TURN')) sawTurnCeremony = true;
      if (!snap.playing && i > 20) break;
      await page.waitForTimeout(100);
    }

    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 6000 });

    expect(sawForbiddenText).toBe(false);
    expect(maxRedundantElements).toBe(0);
    expect(maxBoardShiftPx).toBeLessThanOrEqual(2);
    expect(maxDockShiftPx).toBeLessThanOrEqual(2);
    expect(sawNaturalPressagio).toBe(true);
    expect(sawTurnCeremony).toBe(true);

    // Verifica preservação de informações estratégicas persistentes (Transmutada na carta #1 de Vespera, Foco Ativo, Ordem da Fase, Crônica)
    await expect(page.getByTestId('opp-card-0')).toContainText('Transmutada');
    await expect(page.getByTestId('focus-badge')).toBeVisible();
    await expect(page.getByTestId('priority-status-chip')).toContainText('1º Vespera');
    await expect(page.getByTestId('match-log')).toContainText('Presságio');
    await expect(page.getByTestId('match-log')).toContainText('Transmutação');

    // Valida telemetria instrumentada de tempo efetivamente legível e CPS (descontando enter/exit fades)
    const telemetry = await page.evaluate(() => ({
      records: (window as any).__arcaneCognitiveTelemetry?.getRecords?.() || [],
      summary: (window as any).__arcaneCognitiveTelemetry?.getSummary?.() || null,
    }));

    expect(telemetry.records.length).toBeGreaterThanOrEqual(6);
    expect(telemetry.summary.maxConcurrentPriority).toBe(1);
    for (const rec of telemetry.records) {
      if (rec.category === 'spell_cast') {
        expect(rec.plannedLegibleMs).toBeGreaterThanOrEqual(1900);
        expect(rec.effectiveCps).toBeLessThanOrEqual(16);
      }
      if (rec.category === 'priority_transfer') {
        expect(rec.plannedLegibleMs).toBeGreaterThanOrEqual(950);
      }
      if (rec.category === 'phase_ceremony') {
        expect(rec.plannedLegibleMs).toBeGreaterThanOrEqual(1400);
      }
      if (rec.category === 'card_reveal') {
        expect(rec.plannedLegibleMs).toBeGreaterThanOrEqual(1350);
      }
    }
  });

  test('2. Alternância permanente das 3 opções de leitura (Moderada < Confortável < Deliberada) em Configurações com persistência', async ({
    page,
  }) => {
    await page.clock.install();
    const totals: Record<string, number> = {};

    for (const prof of ['moderate', 'comfortable', 'deliberate'] as const) {
      await startOwnerPlaytestScenario(page, { speed: 'normal', readingProfile: 'comfortable' });

      // Confirma remoção do seletor diagnóstico temporário da barra lateral da Crônica
      await expect(page.getByTestId('reading-profile-switcher')).toHaveCount(0);

      // Alterna pela configuração permanente dentro de Opções (sem rótulo experimental/temporário)
      await page.getByRole('button', { name: /Opções/i }).click();
      const panel = page.getByTestId('reading-profile-settings-panel');
      await expect(panel).toBeVisible();
      await expect(panel).toContainText('Ritmo de Leitura');
      await expect(panel).not.toContainText(/Experimental|Temporário/i);
      await page.getByTestId(`settings-reading-${prof}`).click();
      await expect(page.getByTestId(`settings-reading-${prof}`)).toHaveAttribute('aria-pressed', 'true');
      await page.getByRole('button', { name: /Fechar/i }).click();

      await page.evaluate(() => (window as any).__arcaneCognitiveTelemetry?.clear?.());
      await page.getByTestId('power-btn-olho_arcano').click();
      await page.getByTestId('opp-card-0').click();

      // Percorre todos os timers de playback para comparar os orçamentos planejados.
      // Os cenários adjacentes cobrem exposição e agência com o relógio real.
      await expect(page.getByTestId('btn-skip-playback')).toBeVisible({ timeout: 5000 });
      await page.clock.runFor(30_000);
      await expect(page.getByTestId('btn-skip-playback')).toBeHidden({ timeout: 30000 });
      await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 6000 });

      const records = await page.evaluate(
        () => (window as any).__arcaneCognitiveTelemetry?.getRecords?.() || [],
      );
      expect(records.length).toBeGreaterThanOrEqual(6);
      expect(records.map((record: { profileId: string }) => record.profileId)).toEqual(
        Array(records.length).fill(prof),
      );
      totals[prof] = records.reduce(
        (acc: number, r: { plannedLegibleMs: number }) => acc + (r.plannedLegibleMs || 0),
        0,
      );
    }

    // Ordenação estritamente monotônica preservada entre os 3 perfis permanentes
    expect(totals.moderate).toBeGreaterThan(6000);
    expect(totals.comfortable).toBeGreaterThan(totals.moderate * 1.18);
    expect(totals.deliberate).toBeGreaterThan(totals.comfortable * 1.18);

    // Valida que a preferência selecionada pelo jogador (Deliberada) persiste intacta após recarregar sem query override
    await page.goto('/');
    await page.getByRole('button', { name: /Configurações/i }).click();
    await expect(page.getByTestId('settings-reading-deliberate')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('settings-reading-comfortable').click();
    await expect(page.getByTestId('settings-reading-comfortable')).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /Fechar/i }).click();
  });

  test('3. Agência de ritmo (Pausar P, Passo >, Espaço), Movimento Reduzido sem leitura acelerada e 4 resoluções', async ({
    page,
  }) => {
    // 1. Pausar com P congela o beat pelo tempo que o jogador precisar; Passo > avança 1 evento; Espaço conclui sem perda
    await startOwnerPlaytestScenario(page, { speed: 'normal', readingProfile: 'comfortable' });
    await page.getByTestId('power-btn-olho_arcano').click();
    await page.getByTestId('opp-card-0').click();

    await expect(page.getByTestId('btn-pause-playback')).toBeVisible({ timeout: 2000 });
    await page.waitForTimeout(450);
    await page.keyboard.press('p');
    await expect(page.getByTestId('btn-pause-playback')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('btn-step-playback')).toBeVisible();
    await expect(page.getByTestId('playback-scene-counter')).toHaveText(/^\d+\/\d+$/);

    const pausedCalloutBefore = await page
      .locator('[data-testid="arcane-event-pill"], [data-testid="priority-horizon-rail"]')
      .first()
      .textContent();
    // Aguarda 1800ms pausado e confirma que o playback permaneceu congelado
    await page.waitForTimeout(1800);
    await expect(page.getByTestId('btn-pause-playback')).toHaveAttribute('aria-pressed', 'true');
    const pausedCalloutAfter = await page
      .locator('[data-testid="arcane-event-pill"], [data-testid="priority-horizon-rail"]')
      .first()
      .textContent();
    expect(pausedCalloutAfter).toBe(pausedCalloutBefore);

    // Avança manualmente um passo, devolve foco à mesa (preservando ativação acessível de botões com Espaço) e conclui com Espaço
    await page.getByTestId('btn-step-playback').click();
    await page.waitForTimeout(160);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
    await page.keyboard.press('Space');
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 5000 });
    await expect(page.getByTestId('match-log')).toContainText('Transmutação');

    // 2. Responsividade nas 4 resoluções suportadas sem overflow nem recorte do dock
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1366, height: 820 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(140);
      const fit = await page.evaluate(() => {
        const dock = document.querySelector('[data-testid="powers-dock"]')?.getBoundingClientRect();
        const arena = document.querySelector('.poker-arena')?.getBoundingClientRect();
        return {
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
          dockBottom: dock ? Math.round(dock.bottom) : 9999,
          arenaBottom: arena ? Math.round(arena.bottom) : 0,
        };
      });
      expect(fit.scrollW).toBeLessThanOrEqual(fit.clientW);
      if (vp.height === 720) {
        expect(fit.dockBottom).toBeLessThanOrEqual(720);
        expect(fit.dockBottom).toBeLessThanOrEqual(fit.arenaBottom + 1);
      }
    }
    await page.setViewportSize({ width: 1366, height: 820 });

    // 3. Movimento Reduzido: 0 animações CSS, PriorityHorizonRail estático e resumo persistente (nunca auto-descarta)
    await startOwnerPlaytestScenario(page, { speed: 'reduced', readingProfile: 'comfortable' });
    await expect(page.getByTestId('priority-horizon-rail')).toBeVisible();
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');

    await page.getByTestId('power-btn-olho_arcano').click();
    await page.getByTestId('opp-card-0').click();
    await expect(page.getByTestId('causal-event-strip')).toBeVisible();

    const reducedAnimCount = await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => (a as CSSAnimation).animationName && (a as CSSAnimation).animationName !== '').length,
    );
    expect(reducedAnimCount).toBe(0);

    // Espera 2200ms e confirma que o resumo NÃO desapareceu sozinho (Movimento Reduzido nunca acelera leitura)
    await page.waitForTimeout(2200);
    await expect(page.getByTestId('causal-event-strip')).toBeVisible();
    await expect(page.getByTestId('arcane-event-pill')).toBeVisible();
  });
});
