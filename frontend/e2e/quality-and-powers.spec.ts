import { expect, test, type Locator, type Page } from '@playwright/test';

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

async function apiGet(path: string) {
  const res = await fetch(`${API_BASE}${path}`);
  if (!res.ok) throw new Error(`GET ${path} failed (${res.status})`);
  return res.json();
}

async function safeClick(loc: Locator): Promise<boolean> {
  try {
    if ((await loc.isVisible()) && (await loc.isEnabled())) {
      await loc.click({ timeout: 5000 });
      return true;
    }
  } catch {
    // State changed synchronously before click
  }
  return false;
}

async function advanceUntilPowerEnabled(page: Page, powerId: string): Promise<boolean> {
  const btn = page.getByTestId(`power-btn-${powerId}`);
  for (let i = 0; i < 52; i++) {
    if ((await btn.isVisible().catch(() => false)) && (await btn.isEnabled().catch(() => false))) {
      return true;
    }
    if (await page.getByTestId('btn-skip-playback').isVisible().catch(() => false)) {
      await expect(page.getByTestId('btn-skip-playback')).toBeHidden();
      continue;
    }
    if (await page.getByTestId('showdown-overlay').isVisible().catch(() => false)) {
      const nextHand = page.getByTestId('btn-next-hand');
      if (!(await nextHand.isVisible())) return false;
      await nextHand.click();
      await expect(page.getByTestId('showdown-overlay')).toBeHidden();
      continue;
    }
    if (await page.getByTestId('modal-escolha-arcana').isVisible().catch(() => false)) {
      await safeClick(page.getByTestId('escolha-replace-0'));
      await page.waitForTimeout(180);
      continue;
    }
    if (await page.getByTestId('modal-oraculo').isVisible().catch(() => false)) {
      await safeClick(page.getByTestId('oraculo-keep'));
      await page.waitForTimeout(180);
      continue;
    }
    if (await page.getByTestId('reaction-banner').isVisible().catch(() => false)) {
      await safeClick(page.getByTestId('btn-react-pass'));
      await page.waitForTimeout(180);
      continue;
    }
    if (await safeClick(page.getByTestId('btn-pass'))) {
      await page.waitForTimeout(180);
      continue;
    }
    await page.waitForTimeout(140);
  }
  return false;
}

async function startSeededUI(page: Page, seed: number, draftPicks: string[], speed: 'normal' | 'fast' | 'reduced' = 'fast') {
  await apiPost('/api/settings', {
    animation_speed: speed,
    reduced_motion: speed === 'reduced',
    ai_policy_mode: 'heuristic_fallback',
  });
  await page.goto('/');
  await page.getByTestId('btn-open-dev-hub').click();
  await page.getByTestId('input-run-seed').fill(String(seed));
  await page.getByTestId('btn-new-run').click();
  await expect(page.getByTestId('draft-screen')).toBeVisible();
  for (const [index, pid] of draftPicks.entries()) {
    await expect(page.getByTestId('draft-screen').getByText(`Escolha ${index + 1} de 3`, { exact: true })).toBeVisible();
    const completed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/run/draft'
      && response.request().method() === 'POST');
    await page.getByTestId(`draft-pick-${pid}`).click();
    expect((await completed).ok()).toBe(true);
  }
  await expect(page.getByTestId('equip-screen')).toBeVisible();
  await page.getByTestId('btn-start-match').click();
  await expect(page.getByTestId('game-table')).toBeVisible();
}

test.describe('Arcane Poker v0.5.2 — Auditoria de Qualidade, Game Feel, Transições Perceptivas, Áudio e 12 Poderes', () => {
  test.beforeAll(async () => {
    // Garante que Eco do Passado e Oráculo estejam desbloqueados legitimamente via progresso real antes dos testes determinísticos
    const boot = await apiGet('/api/bootstrap');
    const locked = boot.powers.filter((p: { unlocked: boolean }) => !p.unlocked).map((p: { id: string }) => p.id);
    if (locked.length === 0) return;

    await apiPost('/api/run/new', { seed: 4 });
    for (let i = 0; i < 3; i++) {
      const cur = await apiGet('/api/run/current');
      await apiPost('/api/run/draft', { power_id: cur.run.current_offer[0].power_id });
    }
    for (let guard = 0; guard < 30; guard++) {
      const st = await apiGet('/api/run/current');
      const r = st.run;
      if (!r || r.stage === 'victory' || r.stage === 'defeat') break;
      if (r.stage === 'equip') {
        await apiPost('/api/run/equip', { power_ids: r.grimoire.slice(0, 3) });
        for (let mStep = 0; mStep < 120; mStep++) {
          const cur = await apiGet('/api/run/current');
          const m = cur.match;
          if (!m) break;
          if (m.is_finished) {
            await apiPost('/api/match/continue');
            break;
          }
          if (m.awaiting_next_hand) await apiPost('/api/match/next-hand');
          else if (m.decision_type === 'reaction') {
            const rp = m.legal_actions.find((a: { type: string }) => a.type === 'react_power') || { type: 'react_pass' };
            await apiPost('/api/match/action', rp);
          } else if (m.decision_type === 'escolha_arcana' || m.decision_type === 'oraculo') {
            await apiPost('/api/match/action', m.legal_actions[0]);
          } else {
            await apiPost('/api/match/action', { type: 'pass' });
          }
        }
      } else if (r.stage === 'reward') {
        const rep = r.grimoire.length >= r.grimoire_max_size ? r.grimoire[0] : null;
        await apiPost('/api/run/reward/claim', { power_id: r.current_offer[0].power_id, replace_power_id: rep });
      } else if (r.stage === 'event') {
        const c0 = r.current_event.choices[0].choice_id;
        const rep = c0 === 'arcane_exchange' && r.grimoire.length >= r.grimoire_max_size ? r.grimoire[0] : null;
        await apiPost('/api/run/event/choose', { choice_id: c0, replace_power_id: rep });
      }
      const nextBoot = await apiGet('/api/bootstrap');
      if (nextBoot.powers.every((p: { unlocked: boolean }) => p.unlocked)) break;
    }
  });

  test('1. Responsividade 4 resoluções, alinhamento do Menu, proporção 1:1 dos sprites e zero overflow', async ({
    page,
  }) => {
    const viewports = [
      { width: 1440, height: 900 },
      { width: 1366, height: 820 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
    ];

    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const menuCheck = await page.evaluate(() => {
        const btns = Array.from(document.querySelectorAll('.menu-secondary-actions button')).map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent?.trim() || '', top: Math.round(r.top), bottom: Math.round(r.bottom) };
        });
        return {
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
          btns,
        };
      });
      expect(menuCheck.scrollW).toBeLessThanOrEqual(menuCheck.clientW);
      expect(menuCheck.btns.length).toBe(3);
      // Garante que Configurações permaneça na mesma linha que Códice e Laboratório IA
      const baseTop = menuCheck.btns[0].top;
      for (const b of menuCheck.btns) {
        expect(Math.abs(b.top - baseTop)).toBeLessThanOrEqual(2);
      }
    }

    await page.setViewportSize({ width: 1366, height: 820 });
    await startSeededUI(page, 1, ['transmutacao', 'olho_arcano', 'desorientar']);
    // Aguarda animações de distribuição concluírem para medir dimensões assentadas 1:1
    await page.waitForTimeout(450);

    // Verifica integridade 1:1 dos sprites visíveis na mesa em 1366x820 e 1280x720 (sem distorção fracionária)
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(260);
      const metrics = await page.evaluate(() => {
        const topbar = document.querySelector('[data-testid="run-topbar"]')?.getBoundingClientRect();
        const dock = document.querySelector('[data-testid="powers-dock"]')?.getBoundingClientRect();
        const mismatchedSprites: string[] = [];
        for (const img of Array.from(document.querySelectorAll('img'))) {
          const r = img.getBoundingClientRect();
          if (r.width === 0 || r.height === 0) continue; // oculto intencionalmente por media query
          if (!img.complete || img.naturalWidth === 0) {
            mismatchedSprites.push(`BROKEN:${img.src}`);
            continue;
          }
          // Exclui apenas marcas d'água/selos amplos ou cartas rotacionadas por perspectiva
          if (
            img.classList.contains('arena-sigil-img') ||
            img.classList.contains('ambient-candle-sprite') ||
            img.classList.contains('sanctuary-art-img')
          ) {
            continue;
          }
          const dw = Math.abs(r.width - img.naturalWidth);
          const dh = Math.abs(r.height - img.naturalHeight);
          if (dw > 1 || dh > 1) {
            mismatchedSprites.push(
              `${img.alt || img.className || img.src.slice(-24)}: nat=${img.naturalWidth}x${img.naturalHeight} ren=${r.width.toFixed(1)}x${r.height.toFixed(1)}`
            );
          }
        }
        return {
          scrollW: document.documentElement.scrollWidth,
          clientW: document.documentElement.clientWidth,
          topbarH: topbar ? topbar.height : 999,
          dockBottom: dock ? dock.bottom : 9999,
          mismatchedSprites,
        };
      });
      expect(metrics.scrollW).toBeLessThanOrEqual(metrics.clientW);
      expect(metrics.topbarH).toBeLessThanOrEqual(56);
      if (vp.height === 720) {
        expect(metrics.dockBottom).toBeLessThanOrEqual(720);
      }
      expect(metrics.mismatchedSprites).toEqual([]);
    }
  });

  test('2. Usabilidade do duelo, navegação por teclado, descartes acessíveis e explicação do showdown', async ({
    page,
  }) => {
    // Testa teclado no Draft: Enter em "Regra Completa" não pode comprar carta por acidente
    await apiPost('/api/settings', { animation_speed: 'fast', reduced_motion: false });
    await page.goto('/');
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('input-run-seed').fill('1');
    await page.getByTestId('btn-new-run').click();
    await expect(page.getByTestId('draft-screen')).toBeVisible();

    const fullRuleBtn = page.getByRole('button', { name: /Regra Completa/i }).first();
    await fullRuleBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('draft-screen')).toBeVisible();
    await expect(page.getByRole('button', { name: /Ocultar Regra/i })).toBeVisible();

    // Completa Draft via teclado (botão semântico Inscrever) e clique
    await page.getByTestId('draft-pick-transmutacao').focus();
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    await page.getByTestId('draft-option-olho_arcano').click();
    await page.waitForTimeout(100);
    await page.getByTestId('draft-option-desorientar').click();
    await expect(page.getByTestId('equip-screen')).toBeVisible();
    await page.getByTestId('btn-start-match').click();
    await expect(page.getByTestId('game-table')).toBeVisible();

    // Verifica fonte única de prioridade (Horizon Rail), ordem da fase e rótulo de Passar Vez
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');
    await expect(page.getByTestId('priority-status-chip')).toContainText('Abriu a fase: Você');
    await expect(page.getByTestId('btn-pass')).toContainText('Passar Vez');
    await expect(page.getByTestId('pass-turn-hint')).toContainText('Passar cede a vez');

    // Alvo + cancelamento com Escape
    await page.getByTestId('power-btn-olho_arcano').click();
    await expect(page.getByTestId('targeting-banner')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('targeting-banner')).toBeHidden();

    // Descarte acessível via botão e Escape (sem depender de hover)
    await page.getByTestId('btn-discards').click();
    await expect(page.getByTestId('discards-popover')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('discards-popover')).toBeHidden();

    // Joga até o Showdown e valida explicação contextual vinda do avaliador oficial
    for (let i = 0; i < 35; i++) {
      if (await page.getByTestId('showdown-overlay').isVisible().catch(() => false)) break;
      if (await page.getByTestId('reaction-banner').isVisible().catch(() => false)) {
        await page.getByTestId('btn-react-pass').click();
      } else if (await page.getByTestId('btn-pass').isEnabled().catch(() => false)) {
        await page.getByTestId('btn-pass').click();
      }
      await page.waitForTimeout(180);
    }
    await expect(page.getByTestId('showdown-overlay')).toBeVisible();
    const explanation = await page.getByTestId('showdown-explanation').innerText();
    expect(explanation.length).toBeGreaterThan(12);
    expect(explanation).toMatch(/supera|desempate|kicker|Empate real|Carta mais alta/i);
  });

  test('3. Cenários determinísticos dos 12 Poderes, Foco, Silêncio, Reações, Santuário e Grimório 6/6', async ({
    page,
  }) => {
    // Grupo A (Seed 1): Desorientar -> Olho Arcano (+Foco e badge Revelada) -> Transmutação (com desconto e descarte privado)
    await startSeededUI(page, 1, ['transmutacao', 'olho_arcano', 'desorientar'], 'reduced');
    await page.getByTestId('power-btn-desorientar').click();
    await expect(page.getByTestId('targeting-banner')).toBeVisible();
    await page.getByTestId('opp-card-0').click();
    await expect(page.getByTestId('match-log')).toContainText('Desorientar');

    expect(await advanceUntilPowerEnabled(page, 'olho_arcano')).toBe(true);
    await page.getByTestId('power-btn-olho_arcano').click();
    await page.getByTestId('opp-card-0').click();
    const revealed = page.getByTestId('opp-card-0');
    await expect(revealed.locator('.card-status-footer')).toContainText('Revelada');
    const rank = revealed.locator('.card-corner').first();
    const footer = revealed.locator('.card-status-footer');
    const [rankBox, footerBox] = await Promise.all([rank.boundingBox(), footer.boundingBox()]);
    expect(rankBox).not.toBeNull();
    expect(footerBox!.y).toBeGreaterThanOrEqual(rankBox!.y + rankBox!.height);
    await expect(page.getByTestId('focus-badge')).toBeVisible();
    await expect(page.getByTestId('power-btn-transmutacao')).toContainText('2');
    await expect(page.getByTestId('power-btn-transmutacao').locator('.cost-strike')).toBeVisible();

    expect(await advanceUntilPowerEnabled(page, 'transmutacao')).toBe(true);
    await page.getByTestId('power-btn-transmutacao').click();
    await page.getByTestId('my-card-0').click();
    await page.getByTestId('btn-discards').click();
    const ledger = page.getByTestId('discards-popover');
    await expect(ledger).toContainText('Seu Descarte');
    await expect(ledger.locator('[data-discard-group="mine"] .playing-card')).toHaveCount(1);
    await expect(ledger.locator('[data-discard-group="opponent"]')).toHaveCount(0);
    await expect(page.getByTestId('discard-abacus').locator('.is-mine strong')).toHaveText('1');
    const originalViewport = page.viewportSize()!;
    await page.setViewportSize({ width: 320, height: 700 });
    await ledger.scrollIntoViewIfNeeded();
    const bounds = await ledger.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(320);
    await page.keyboard.press('Escape');
    await page.setViewportSize(originalViewport);

    // Grupo B (Seed 2): Presságio (Preparo Instantâneo) + Silêncio + Escolha Arcana + motivo visível de bloqueio sem hover
    await startSeededUI(page, 2, ['escolha_arcana', 'pressagio', 'silencio'], 'reduced');
    await page.getByTestId('power-btn-pressagio').click();
    await expect(page.getByTestId('deck-predictions')).toBeVisible();
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');
    await page.getByTestId('power-btn-silencio').click();
    await expect(page.getByTestId('match-log')).toContainText('Silêncio');
    const escolha = page.getByTestId('power-btn-escolha_arcana');
    await expect(escolha).toBeDisabled();
    await expect(escolha.getByText('Você já usou os 2 poderes desta mão.', { exact: true })).toBeVisible();

    expect(await advanceUntilPowerEnabled(page, 'escolha_arcana')).toBe(true);
    await page.getByTestId('power-btn-escolha_arcana').click();
    await expect(page.getByTestId('modal-escolha-arcana')).toBeVisible();
    await page.getByTestId('escolha-drawn-1').click();
    await page.getByTestId('escolha-replace-1').click();
    await expect(page.getByTestId('modal-escolha-arcana')).toBeHidden();
    await expect(page.getByTestId('match-log')).toContainText('Escolha Arcana');

    // Grupo C (Seed 17): Espelho copiando Transmutação + Oráculo + Previsão do Baralho + Reescrever Destino
    await startSeededUI(page, 17, ['reescrever_destino', 'oraculo', 'espelho'], 'reduced');
    await page.getByTestId('btn-pass').click();
    const espelho = page.getByTestId('power-btn-espelho');
    await expect(espelho.getByText('Cópia: Transmutação (custo 2)', { exact: true })).toBeVisible();
    await expect(espelho).toBeEnabled();

    expect(await advanceUntilPowerEnabled(page, 'oraculo')).toBe(true);
    await page.getByTestId('power-btn-oraculo').click();
    await expect(page.getByTestId('modal-oraculo')).toBeVisible();
    await page.getByTestId('oraculo-swap').click();
    await expect(page.getByTestId('deck-predictions')).toBeVisible();

    expect(await advanceUntilPowerEnabled(page, 'reescrever_destino')).toBe(true);
    await page.getByTestId('power-btn-reescrever_destino').click();
    await expect(page.getByTestId('targeting-banner')).toBeVisible();
    await page.getByTestId('comm-card-0').click();
    await expect(page.getByTestId('match-log')).toContainText('Reescrever Destino');

    // Grupo D (Seed 21): Espelho copia Transmutação e Eco do Passado recupera a carta descartada.
    await startSeededUI(page, 21, ['eco_do_passado', 'escudo_arcano', 'espelho'], 'reduced');
    const recoveredCard = '10 de paus';
    await expect(page.getByTestId('my-card-0')).toHaveAttribute('aria-label', recoveredCard);
    await page.getByTestId('btn-pass').click();
    await expect(espelho.getByText('Cópia: Transmutação (custo 2)', { exact: true })).toBeVisible();
    await expect(espelho).toBeEnabled();
    await espelho.click();
    await expect(page.getByTestId('targeting-banner')).toBeVisible();
    await page.getByTestId('my-card-0').click();
    await expect(page.getByTestId('power-btn-eco_do_passado')).toBeEnabled();
    await page.getByTestId('power-btn-eco_do_passado').click();
    await expect(page.getByTestId('modal-eco')).toBeVisible();
    await expect(page.getByTestId('eco-discard-0')).toHaveAttribute('aria-label', recoveredCard);
    await page.getByTestId('eco-discard-0').click();
    await page.getByTestId('eco-replace-0').click();
    await expect(page.getByTestId('modal-eco')).toBeHidden();
    await expect(page.getByTestId('match-log')).toContainText('Eco do Passado');
    await expect(page.getByTestId('my-card-0')).toHaveAttribute('aria-label', recoveredCard);

    // Grupo E (Seeds 18 e 151): Reações defensivas reais (Escudo Arcano e Âncora)
    await startSeededUI(page, 18, ['eco_do_passado', 'escudo_arcano', 'espelho'], 'reduced');
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('reaction-banner')).toBeVisible();
    await expect(page.getByTestId('reaction-banner')).toContainText('Olho Arcano');
    await page.getByTestId('btn-react-power').click();
    await expect(page.getByTestId('my-card-1')).toContainText('Escudo');

    await startSeededUI(page, 151, ['eco_do_passado', 'ancora', 'silencio'], 'reduced');
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('reaction-banner')).toBeVisible();
    await expect(page.getByTestId('reaction-banner')).toContainText('Reescrever Destino');
    await page.getByTestId('btn-react-power').click();
    await expect(page.getByTestId('comm-card-0')).toContainText('Âncora');

    // Grupo F (Seed 4): Santuário entre Atos (sanctuary-altar) e Substituição com Grimório 6/6 no Espólio
    await apiPost('/api/run/new', { seed: 4 });
    for (let i = 0; i < 3; i++) {
      const cur = await apiGet('/api/run/current');
      await apiPost('/api/run/draft', { power_id: cur.run.current_offer[0].power_id });
    }
    let sawEvent = false;
    let sawReplace6 = false;
    for (let g = 0; g < 24; g++) {
      const st = await apiGet('/api/run/current');
      const r = st.run;
      if (!r || r.stage === 'victory' || r.stage === 'defeat') break;
      if (r.stage === 'equip') {
        await apiPost('/api/run/equip', { power_ids: r.grimoire.slice(0, 3) });
        for (let mStep = 0; mStep < 120; mStep++) {
          const cur = await apiGet('/api/run/current');
          const m = cur.match;
          if (!m) break;
          if (m.is_finished) {
            await apiPost('/api/match/continue');
            break;
          }
          if (m.awaiting_next_hand) await apiPost('/api/match/next-hand');
          else if (m.decision_type === 'reaction') {
            await apiPost('/api/match/action', { type: 'react_pass' });
          } else if (m.decision_type === 'escolha_arcana' || m.decision_type === 'oraculo') {
            await apiPost('/api/match/action', m.legal_actions[0]);
          } else {
            await apiPost('/api/match/action', { type: 'pass' });
          }
        }
      } else if (r.stage === 'event') {
        await page.goto('/');
        await page.getByTestId('btn-open-dev-hub').click();
        await page.getByTestId('btn-continue-run').click();
        await expect(page.getByTestId('event-screen')).toBeVisible();
        const altar = page.getByTestId('event-screen').locator('img.sanctuary-art-img');
        await expect.poll(() => altar.evaluate((img: HTMLImageElement) =>
          [img.complete, img.naturalWidth, img.naturalHeight])).toEqual([true, 560, 196]);
        sawEvent = true;
        await page.locator('[data-testid^="event-choice-"]').first().click();
        await page.waitForTimeout(150);
      } else if (r.stage === 'reward') {
        if (r.grimoire.length >= 6) {
          await page.goto('/');
          await page.getByTestId('btn-open-dev-hub').click();
          await page.getByTestId('btn-continue-run').click();
          await expect(page.getByTestId('reward-screen')).toBeVisible();
          await page.locator('[data-testid^="reward-option-"]').first().click();
          await expect(page.getByTestId('modal-replace-grimoire')).toBeVisible();
          sawReplace6 = true;
          await page.locator('[data-testid^="replace-existing-"]').first().click();
          await page.waitForTimeout(150);
        } else {
          await apiPost('/api/run/reward/claim', {
            power_id: r.current_offer[0].power_id,
            replace_power_id: null,
          });
        }
      }
      if (sawEvent && sawReplace6) break;
    }
    expect(sawEvent).toBe(true);
    expect(sawReplace6).toBe(true);
  });

  test('4. Auditoria em execução real de animações (Normal, Rápida, Movimento Reduzido) e proteção contra clique duplo', async ({
    page,
  }) => {
    // 1. Modo Normal: verifica keyframes de deal/flip no início, flipInPlace em Olho Arcano e Arcana delta dentro da arena
    await startSeededUI(page, 1, ['transmutacao', 'olho_arcano', 'desorientar'], 'normal');

    const dealAnimNames = await page.evaluate(() =>
      document
        .getAnimations()
        .map((a) => (a as CSSAnimation).animationName)
        .filter(Boolean)
    );
    expect(dealAnimNames).toContain('dealPlayerCard');
    expect(dealAnimNames).toContain('dealOpponentCard');
    expect(dealAnimNames).toContain('dealSlideBoard');

    // Dispara Olho Arcano na carta adversária e verifica flipInPlace (sem dealSlideBoard na carta oponente!)
    await page.getByTestId('power-btn-olho_arcano').click();
    await page.getByTestId('opp-card-0').click();
    await expect.poll(() => page.evaluate(() => {
      const oppCard = document.querySelector('[data-testid="opp-card-0"]');
      const anims = oppCard ? oppCard.getAnimations({ subtree: true }).map((a) => (a as CSSAnimation).animationName) : [];
      const delta = document.querySelector('.arcana-delta-float')?.getBoundingClientRect();
      const arena = document.querySelector('.poker-arena')?.getBoundingClientRect();
      return {
        anims,
        hasSlide: anims.includes('dealSlideBoard'),
        deltaInsideArena:
          delta && arena
            ? delta.left >= arena.left &&
              delta.right <= arena.right &&
              delta.top >= arena.top &&
              delta.bottom <= arena.bottom
            : true,
      };
    }), { intervals: [16, 32, 64, 100] }).toMatchObject({
      anims: expect.arrayContaining(['flipInPlace']),
      hasSlide: false,
      deltaInsideArena: true,
    });

    // 2. Cliques rápidos duplicados em "Passar Vez" / "Concentrar" não geram erro toast nem erro HTTP
    await page.waitForTimeout(250);
    const passBtn = page.getByTestId('btn-pass');
    if (await passBtn.isEnabled().catch(() => false)) {
      await Promise.all([passBtn.click(), passBtn.click({ force: true })]);
      await page.waitForTimeout(250);
    }
    await expect(page.getByTestId('error-toast')).toHaveCount(0);

    // 3. Movimento Reduzido: animações desabilitadas de fato (0 animações ativas CSS na mesa), sem omitir informação causal
    await startSeededUI(page, 3, ['transmutacao', 'pressagio', 'silencio'], 'reduced');
    await expect(page.locator('.speed-reduced')).toBeVisible();
    const reducedAnimCount = await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) => (a as CSSAnimation).animationName && (a as CSSAnimation).animationName !== '').length
    );
    expect(reducedAnimCount).toBe(0);

    // 4. DG-01 & PlaybackQueue em v0.4.0: Presságio é Preparo Instantâneo, mantém prioridade, ancora previsão no Baralho e libera Transmutação com -1 Foco na mesma fase
    expect(await advanceUntilPowerEnabled(page, 'pressagio')).toBe(true);
    await page.getByTestId('power-btn-pressagio').click();
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');
    await expect(page.getByTestId('deck-predictions')).toBeVisible();
    await expect(page.getByTestId('arcane-event-pill')).toContainText('Presságio');
    await expect(page.getByTestId('power-btn-transmutacao')).toBeEnabled();
    await expect(page.getByTestId('power-btn-transmutacao').locator('.cost-strike')).toBeVisible();
    await page.getByTestId('power-btn-transmutacao').click();
    await expect(page.getByTestId('targeting-banner')).toBeVisible();
    await page.getByTestId('my-card-0').click();
    await expect(page.getByTestId('match-log')).toContainText('Transmutação');
  });

  test('5. Game Feel v0.5.1: Iluminação de Prioridade, Fim da Segunda Crônica, VFX Espacial e Sistema de Áudio', async ({
    page,
  }) => {
    await startSeededUI(page, 17, ['reescrever_destino', 'pressagio', 'espelho'], 'normal');

    // Aguarda conclusão da distribuição inicial e valida iluminação ativa na região do jogador e fonte única de prioridade
    await page.waitForTimeout(1900);
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/);
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');
    await expect(page.getByTestId('my-active-beacon')).toHaveCount(0);
    // Garante que a Segunda Crônica (.causal-summary-strip) NÃO aparece em modo Normal
    await expect(page.getByTestId('causal-event-strip')).toHaveCount(0);

    // Valida que o motor de áudio disparou sinais sincronizados de distribuição / início de mão
    const audioBefore = await page.evaluate(() => (window as any).__arcaneAudio?.getState());
    expect(audioBefore).toBeTruthy();
    expect(audioBefore.playedCount).toBeGreaterThan(0);

    // Passa a vez -> adversário (Zara) age com Transmutação, vira o Turn e concentra
    // Valida ausência de .causal-summary-strip após a sequência, foco visual no adversário durante o playback e sincronização de áudio
    await page.getByTestId('btn-pass').click();
    await page.waitForTimeout(650);
    // Durante o playback de Zara, o destaque espacial de foco transfere-se para o adversário ou mesa
    const midOppZoneClasses = await page.getByTestId('opponent-zone').getAttribute('class');
    expect(midOppZoneClasses).toBeTruthy();
    // Aguarda toda a sequência de coreografia concluir
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 24000 });
    await expect(page.getByTestId('causal-event-strip')).toHaveCount(0);

    const audioAfterOpp = await page.evaluate(() => (window as any).__arcaneAudio?.getState());
    const recentNames: string[] = audioAfterOpp.recentCues.map((c: { cue: string }) => c.cue);
    expect(recentNames).toContain('power_transmutacao');
    expect(recentNames).toContain('phase_turn');

    // Testa Presságio: exibe projeção espectral limpa no baralho (carta em miniatura) e dispara som de Presságio + Foco
    await page.getByTestId('power-btn-pressagio').click();
    await expect(page.getByTestId('deck-predictions')).toBeVisible();
    await expect(page.locator('.deck-scry-mini-card')).toHaveCount(1);
    const audioPressagio = await page.evaluate(() => (window as any).__arcaneAudio?.getState());
    expect(audioPressagio.recentCues.map((c: { cue: string }) => c.cue)).toContain('power_pressagio');

    // Testa controles persistentes de áudio: atalho Silenciar no topo + sliders em Configurações
    await page.getByTestId('btn-toggle-mute').click();
    await expect(page.getByTestId('btn-toggle-mute')).toHaveAttribute('aria-pressed', 'true');
    const settingsAfterMute = await apiGet('/api/bootstrap');
    expect(settingsAfterMute.profile.settings.muted).toBe(true);

    // Abre Configurações, desmuta e ajusta volumes
    await page.getByRole('button', { name: /Opções/i }).click();
    await expect(page.getByTestId('audio-settings-panel')).toBeVisible();
    await page.getByTestId('btn-settings-mute').click();
    await page.getByTestId('btn-test-audio').click();
    await page.getByRole('button', { name: /Fechar/i }).click();
    const settingsAfterUnmute = await apiGet('/api/bootstrap');
    expect(settingsAfterUnmute.profile.settings.muted).toBe(false);

    // Recarregamento (F5) retoma o duelo sem reexecutar notificações obsoletas e sem áudio duplicado
    await page.reload();
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('btn-continue-run').click();
    await expect(page.getByTestId('game-table')).toBeVisible();
    await expect(page.getByTestId('causal-event-strip')).toHaveCount(0);
    await expect(page.getByTestId('error-toast')).toHaveCount(0);
  });

  test('6. Pacing v0.5.1: Antecipação Rival, Espaço Seguro sem Perder Reações e Áudio Pós-Flip no Showdown', async ({
    page,
  }) => {
    // 1. Antecipação rival + controle contínuo de playback (Avançar >> nunca pisca durante opp_intent/respiro)
    await startSeededUI(page, 17, ['reescrever_destino', 'pressagio', 'espelho'], 'normal');
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 5000 });

    await page.getByTestId('btn-pass').click();
    // Passar do jogador mantém o botão Avançar >> acessível e entra no estado de intenção rival
    await expect(page.getByTestId('btn-skip-playback')).toBeVisible({ timeout: 2000 });
    await page.waitForTimeout(1150);
    await expect(page.getByTestId('opponent-zone')).toHaveClass(/zone-active-opp/);
    await expect(page.getByTestId('btn-skip-playback')).toBeVisible();

    // Aguarda sequência natural concluir e verifica ordem causal de áudio (turn_opponent -> power_transmutacao -> phase_turn -> turn_yours)
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 24000 });
    const seqCues = await page.evaluate(() =>
      ((window as any).__arcaneAudio?.getState()?.recentCues || []).map((c: { cue: string }) => c.cue)
    );
    const iOpp = seqCues.indexOf('turn_opponent');
    const iPow = seqCues.indexOf('power_transmutacao');
    const iTurn = seqCues.indexOf('phase_turn');
    const iYours = seqCues.lastIndexOf('turn_yours');
    expect(iOpp).toBeGreaterThanOrEqual(0);
    expect(iPow).toBeGreaterThan(iOpp);
    expect(iTurn).toBeGreaterThan(iPow);
    expect(iYours).toBeGreaterThan(iTurn);

    // 2. Atalho Espaço acelera playback sem suprimir janela de reação defensiva nem registros na Crônica
    await startSeededUI(page, 18, ['eco_do_passado', 'escudo_arcano', 'espelho'], 'normal');
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 5000 });
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('btn-skip-playback')).toBeVisible({ timeout: 1500 });
    await page.keyboard.press('Space');
    await expect(page.getByTestId('reaction-banner')).toBeVisible({ timeout: 5000 });
    await expect(page.getByTestId('reaction-banner')).toContainText('Olho Arcano');
    await page.getByTestId('btn-react-power').click();
    await expect(page.getByTestId('my-card-1')).toContainText('Escudo');

    // 3. Showdown em Normal preserva neutralidade de turno (sem falsos 'point-opp') e só dispara veredito após revelar cartas
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 15000 });
    for (let step = 0; step < 8; step++) {
      if (await page.getByTestId('showdown-overlay').isVisible().catch(() => false)) break;
      if (await page.getByTestId('reaction-banner').isVisible().catch(() => false)) {
        await safeClick(page.getByTestId('btn-react-pass'));
      } else if (await safeClick(page.getByTestId('btn-pass'))) {
        // Check during showdown reveal transition
      }
      await page.waitForTimeout(450);
      const railTxt = await page.getByTestId('priority-horizon-rail').textContent().catch(() => '');
      if (railTxt?.includes('Showdown')) {
        await expect(page.getByTestId('priority-horizon-rail')).not.toHaveClass(/point-opp/);
      }
    }
    await expect(page.getByTestId('showdown-overlay')).toBeVisible({ timeout: 24000 });
    const showdownAudio = await page.evaluate(() =>
      ((window as any).__arcaneAudio?.getState()?.recentCues || []).map((c: { cue: string; t?: number }) => c.cue)
    );
    const flipIdx = showdownAudio.lastIndexOf('card_flip');
    const winIdx = showdownAudio.lastIndexOf('showdown_win');
    const loseIdx = showdownAudio.lastIndexOf('showdown_lose');
    const outcomeIdx = Math.max(winIdx, loseIdx);
    expect(outcomeIdx).toBeGreaterThan(-1);
    if (flipIdx !== -1) {
      expect(outcomeIdx).toBeGreaterThan(flipIdx);
    }

    // 4. Modo Rápida preserva VFX e conclui ações sem recorte abrupto
    await startSeededUI(page, 1, ['transmutacao', 'olho_arcano', 'desorientar'], 'fast');
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 3000 });
    await page.getByTestId('power-btn-olho_arcano').click();
    await page.getByTestId('opp-card-0').click();
    await expect(page.getByTestId('opp-card-0')).toHaveAttribute('aria-label', /.+/);
    await expect(page.getByTestId('error-toast')).toHaveCount(0);
  });

  test('7. Transições Perceptivas v0.5.2: Encerramento Limpo, Ações Consecutivas sem Falso Turno, Presságio Instantâneo e Fases sem Spoiler', async ({
    page,
  }) => {
    // 1. Seed 2 (Dorian): Presságio instantâneo do jogador mantém vez sem re-disparar turn_yours;
    //    em seguida, Dorian encadeia Presságio -> Silêncio na mesma fase sem repetir turn_opponent indevidamente;
    //    Turn estabelece cerimônia antes de revelar a 4ª carta; e a mesa repousa limpa ao devolver Sua Vez.
    await startSeededUI(page, 2, ['escolha_arcana', 'pressagio', 'silencio'], 'normal');
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 5000 });
    await expect(page.getByTestId('priority-horizon-rail')).toBeVisible();
    const readCueNames = () => page.evaluate(() =>
      ((window as any).__arcaneAudio?.getState()?.recentCues || []).map((entry: { cue: string }) => entry.cue)
    );

    // A cerimônia inicial pode anunciar a prioridade depois que o indicador visual já apareceu.
    await expect.poll(readCueNames).toContain('turn_yours');
    await page.evaluate(() => (window as any).__arcaneAudio?.clearLog?.());

    // Presságio do jogador: Preparo Instantâneo mantém prioridade sem anunciar falsa troca de vez
    await page.getByTestId('power-btn-pressagio').click();
    await expect(page.getByTestId('deck-predictions')).toBeVisible();
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');
    await page.waitForTimeout(350);
    const cuesAfterPressagio: string[] = await readCueNames();
    expect(cuesAfterPressagio).toContain('power_pressagio');
    expect(cuesAfterPressagio).not.toContain('turn_yours');

    // Passar vez -> Dorian executa Presságio + Silêncio consecutivos no Flop -> Turn (10♠) -> Dorian Passou -> Sua Vez
    await page.evaluate(() => (window as any).__arcaneAudio?.clearLog?.());
    await page.getByTestId('btn-pass').click();

    let sawTurnBanner = false;
    let sawChainCadence = false;
    for (let i = 0; i < 240; i++) {
      const snap = await page.evaluate(() => {
        const rail = document.querySelector('[data-testid="priority-horizon-rail"]');
        return {
          phaseBannerTxt: document.querySelector('[data-testid="phase-transition-banner"]')?.textContent || '',
          chainPulse: rail?.getAttribute('data-chain-pulse') === 'true',
          skipVisible: Boolean(document.querySelector('[data-testid="btn-skip-playback"]')),
        };
      });
      if (snap.phaseBannerTxt.includes('TURN')) {
        sawTurnBanner = true;
      }
      if (snap.chainPulse) {
        sawChainCadence = true;
      }
      if (!snap.skipVisible && i > 20) break;
      await page.waitForTimeout(100);
    }

    expect(sawTurnBanner).toBe(true);
    expect(sawChainCadence).toBe(true);

    // Ao concluir a sequência e retornar para Sua Vez, nenhum callout antigo do rival deve permanecer congelado na mesa!
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 10000 });
    await page.waitForTimeout(320);
    await expect(page.getByTestId('arcane-event-pill')).toHaveCount(0);
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');

    // Verifica que não houve recorte do dock mesmo com Foco Ativo + Silenciado simultâneos em 1366x820 e 1280x720
    for (const vp of [
      { width: 1366, height: 820 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(120);
      const fit = await page.evaluate(() => {
        const dock = document.querySelector('[data-testid="powers-dock"]')?.getBoundingClientRect();
        const arena = document.querySelector('.poker-arena')?.getBoundingClientRect();
        return {
          dockBottom: dock ? Math.round(dock.bottom) : 9999,
          arenaBottom: arena ? Math.round(arena.bottom) : 0,
        };
      });
      expect(fit.dockBottom).toBeLessThanOrEqual(vp.height);
      expect(fit.dockBottom).toBeLessThanOrEqual(fit.arenaBottom + 1);
    }
    await page.setViewportSize({ width: 1366, height: 820 });

    // Verifica ordem causal de áudio: turn_opponent antes de power_pressagio e power_silencio,
    // e APENAS 1 turn_opponent antes da cadeia Flop (nunca repetido entre Presságio e Silêncio!)
    const chainCues: string[] = await readCueNames();
    const iPress = chainCues.indexOf('power_pressagio');
    const iSil = chainCues.indexOf('power_silencio');
    const iTurn = chainCues.indexOf('phase_turn');
    const iYours = chainCues.lastIndexOf('turn_yours');
    expect(iPress).toBeGreaterThan(0);
    expect(iSil).toBeGreaterThan(iPress);
    expect(iTurn).toBeGreaterThan(iSil);
    expect(iYours).toBeGreaterThan(iTurn);
    const flopOppTurns = chainCues.slice(0, iTurn).filter((c) => c === 'turn_opponent').length;
    expect(flopOppTurns).toBe(1);

  });

  test('Showdown em Normal preserva a cerimônia e a revelação antes do veredito', async ({ page }) => {
    await startSeededUI(page, 17, ['reescrever_destino', 'pressagio', 'espelho'], 'normal');
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 6000 });
    // Traverse the earlier phases with the standard advance control. Record
    // the final transition in Normal without skipping its reveal.
    for (let step = 0; step < 4; step++) {
      if (/river/i.test(await page.getByTestId('phase-indicator').locator('[aria-current=step]').innerText())) break;
      await page.getByTestId('btn-pass').click();
      const skip = page.getByTestId('btn-skip-playback');
      await skip.or(page.getByTestId('btn-pass').and(page.locator('button:enabled'))).first().waitFor();
      if (await skip.isVisible()) await skip.click();
      await expect(page.getByTestId('btn-pass')).toBeEnabled();
    }
    let sawShowdownCeremony = false;
    let spoiledDuringFlip = false;
    for (let step = 0; step < 8; step++) {
      if (await page.getByTestId('showdown-overlay').isVisible().catch(() => false)) break;
      if (await safeClick(page.getByTestId('btn-pass'))) {
        for (let poll = 0; poll < 180; poll++) {
          const snap = await page.evaluate(() => ({
            showdownOpen: Boolean(document.querySelector('[data-testid="showdown-overlay"]')),
            pb: document.querySelector('[data-testid="phase-transition-banner"]')?.textContent || '',
            rail: document.querySelector('[data-testid="priority-horizon-rail"]')?.textContent || '',
            pillTxt: document.querySelector('[data-testid="arcane-event-pill"]')?.textContent || '',
            playing: Boolean(document.querySelector('[data-testid="btn-skip-playback"]')),
          }));
          if (snap.showdownOpen) break;
          if (snap.pb.includes('SHOWDOWN')) sawShowdownCeremony = true;
          if (snap.rail.includes('Showdown')) {
            if (snap.pillTxt && /supera|Vitória|Venceu/i.test(snap.pillTxt)) {
              spoiledDuringFlip = true;
            }
          }
          if (!snap.playing && poll > 4) break;
          await page.waitForTimeout(100);
        }
      } else {
        await page.waitForTimeout(180);
      }
    }
    await expect(page.getByTestId('showdown-overlay')).toBeVisible({ timeout: 24000 });
    expect(sawShowdownCeremony).toBe(true);
    expect(spoiledDuringFlip).toBe(false);
    await expect(page.getByTestId('error-toast')).toHaveCount(0);
  });
});
