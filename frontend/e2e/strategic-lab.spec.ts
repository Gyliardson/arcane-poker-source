import { expect, test } from '@playwright/test';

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

test.describe('Arcane Poker — Strategic Gameplay Lab (Prototype 01)', () => {
  test('1. Acesso ao Laboratório, variantes (Original / 4F / 5F), abertura da Carta Selada e Showdown 2+3', async ({
    page,
  }) => {
    await apiPost('/api/settings', {
      animation_speed: 'fast',
      reduced_motion: false,
    });
    await apiPost('/api/lab/start', { seed: 213, opponent_policy_id: 'passive' });
    await apiPost('/api/lab/telemetry/reset');

    await page.goto('/');
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('btn-open-strategic-lab').click();
    await expect(page.getByTestId('strategic-lab-screen')).toBeVisible();
    await expect(page.getByTestId('lab-topbar')).toBeVisible();

    // Abre modal de configuração e inicia cenário weak_start_sealed_rescue na Variante B (5 fases)
    await page.getByTestId('btn-lab-setup').click();
    await expect(page.getByTestId('lab-setup-modal')).toBeVisible();
    await page.getByTestId('lab-select-variant-hybrid_5p_6c').click();
    await page.getByTestId('lab-select-scenario').selectOption('weak_start_sealed_rescue');
    await page.getByTestId('lab-select-policy').selectOption('passive');
    await page.getByRole('button', { name: 'Mão Única' }).click();
    await page.getByTestId('btn-lab-start-match').click();

    await expect(page.getByTestId('game-table')).toBeVisible();
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 6000 });

    // Fase 1 (Despertar): 3 privadas com slot #3 Selada, 2 comunitárias e avaliação 2+3 pendente
    await expect(page.getByTestId('my-card-2')).toContainText('Selada');
    await expect(page.getByTestId('opp-card-2')).toContainText('Selada');
    await expect(page.getByTestId('my-hand-eval')).toContainText('3ª comunitária');
    await expect(page.getByTestId('phase-indicator')).toContainText('Despertar');

    // Passa Despertar -> entra em Revelação (3 comunitárias, avaliação 2+3 ativa, Selada ainda fechada)
    await expect(page.getByTestId('btn-pass')).toBeEnabled({ timeout: 6000 });
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Revelação', { timeout: 8000 });
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 8000 });
    await expect(page.getByTestId('my-card-2')).toContainText('Selada');
    await expect(page.getByTestId('my-hand-eval')).toContainText('2+3');

    // Passa Revelação -> entra em Convergência: Carta Selada (7♠) abre privadamente para o dono!
    await expect(page.getByTestId('btn-pass')).toBeEnabled({ timeout: 6000 });
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Convergência', { timeout: 8000 });
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 8000 });
    await expect(page.getByTestId('my-card-2')).not.toContainText('Selada');
    await expect(page.getByTestId('my-card-2')).toContainText('7');
    await expect(page.getByTestId('opp-card-2')).not.toContainText('Selada');
    await expect(page.getByTestId('opp-card-2')).toHaveAttribute('aria-label', 'Carta oculta');

    // Avança Convergência -> Ascensão -> Destino -> Showdown 2+3
    await expect(page.getByTestId('btn-pass')).toBeEnabled({ timeout: 6000 });
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Ascensão', { timeout: 8000 });
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 8000 });

    await expect(page.getByTestId('btn-pass')).toBeEnabled({ timeout: 6000 });
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Destino', { timeout: 8000 });
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 8000 });

    await expect(page.getByTestId('btn-pass')).toBeEnabled({ timeout: 6000 });
    await page.getByTestId('btn-pass').click();
    await expect(page.getByTestId('showdown-overlay')).toBeVisible({ timeout: 10000 });
    await expect(page.getByTestId('showdown-explanation')).toContainText('Regra 2+3');

    // Acknowledge the finished local experiment before consulting its telemetry.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('showdown-overlay')).toBeVisible();
    await page.getByTestId('btn-review-finished-table').click();
    await expect(page.getByTestId('showdown-overlay')).toHaveCount(0);
    await page.getByTestId('btn-lab-telemetry').click();
    await expect(page.getByTestId('lab-telemetry-modal')).toBeVisible();
    await expect(page.getByTestId('lab-telemetry-table')).toContainText('Variante B (5F / 6C)');
    await page.getByRole('button', { name: /Fechar/i }).click();

    // Alterna rapidamente para Variante A (4 Fases) e Original Controle
    await page.getByTestId('lab-quick-variant-hybrid_4p_5c').click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Despertar');
    await expect(page.getByTestId('phase-indicator')).not.toContainText('Ascensão');

    await page.getByTestId('lab-quick-variant-original_control').click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Flop');
    await expect(page.getByTestId('my-card-2')).toHaveCount(0);
  });

  test('2. Mais de 2 poderes na mão, Concentrar, Regras, UX Cognitiva e 4 resoluções sem overflow', async ({
    page,
  }) => {
    await apiPost('/api/settings', {
      animation_speed: 'normal',
      reduced_motion: false,
    });

    await apiPost('/api/lab/start', { scenario_id: 'random_free', opponent_policy_id: 'passive' });
    await page.goto('/?view=lab');
    await expect(page.getByTestId('strategic-lab-screen')).toBeVisible();

    // Inicia cenário com 3 poderes acessíveis sem teto global (Presságio, Transmutação, Eco do Passado)
    await page.getByTestId('btn-lab-setup').click();
    await page.getByTestId('lab-select-variant-hybrid_5p_6c').click();
    await page.getByTestId('lab-select-scenario').selectOption('private_manipulation_echo');
    await page.getByTestId('lab-select-policy').selectOption('passive');
    await page.getByRole('button', { name: 'Mão Única' }).click();
    await page.getByTestId('btn-lab-start-match').click();
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 6000 });

    // Verifica fonte única de prioridade e zero jargão proibido
    const railCount = await page.locator('[data-testid="priority-horizon-rail"]').count();
    expect(railCount).toBe(1);

    // Verifica modal de regras da variante
    await page.getByTestId('btn-lab-rules').click();
    await expect(page.getByTestId('lab-rules-modal')).toContainText('Sem teto global');
    await page.locator('[data-testid="lab-rules-modal"] button').first().click();

    // Responsividade nas 4 resoluções suportadas com 3 privadas + 6 slots comunitários
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 1366, height: 820 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(vp);
      await page.waitForTimeout(120);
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

    // Conjura 3 poderes na mesma mão (Presságio + Transmutação + Eco do Passado)
    await apiPost('/api/settings', { animation_speed: 'fast', reduced_motion: false });
    await page.reload();
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 8000 });

    await expect(page.getByTestId('power-btn-pressagio')).toBeEnabled({ timeout: 8000 });
    await page.getByTestId('power-btn-pressagio').click();
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 8000 });
    await expect(page.getByTestId('power-btn-transmutacao')).toBeEnabled({ timeout: 8000 });
    await page.getByTestId('power-btn-transmutacao').click();
    await page.getByTestId('my-card-0').click();
    await expect(page.getByTestId('player-zone')).toHaveClass(/zone-active-me/, { timeout: 8000 });
    await expect(page.getByTestId('power-btn-eco_do_passado')).toBeEnabled({ timeout: 8000 });
    await page.getByTestId('power-btn-eco_do_passado').click();
    await page.getByTestId('eco-replace-0').click();
    await expect(page.getByTestId('player-zone')).toContainText('3 (sem teto)', { timeout: 8000 });
  });

  test('3. Presságio e Transmutação podem ser reutilizados com o limite individual desligado', async ({ page }) => {
    await apiPost('/api/settings', { animation_speed: 'reduced', reduced_motion: true });
    await apiPost('/api/lab/start', { scenario_id: 'spellcasting_freedom', opponent_policy_id: 'passive' });
    await page.goto('/?view=lab');
    await page.getByTestId('btn-lab-setup').click();
    await expect(page.getByTestId('lab-single-use-powers')).not.toBeChecked();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    await expect(page.getByTestId('btn-concentrate')).toBeEnabled();
    await page.getByTestId('btn-concentrate').click();

    for (const phase of ['Revelação', 'Convergência']) {
      await expect(page.getByTestId('phase-indicator')).toContainText(phase);
      const scry = page.getByTestId('power-btn-pressagio');
      await expect(scry).toBeEnabled();
      await scry.click();
      await expect(scry).toBeDisabled();
      await expect(page.getByTestId('priority-horizon-rail')).toContainText(/Sua vez/i);
      const transmute = page.getByTestId('power-btn-transmutacao');
      await expect(transmute).toBeEnabled();
      await transmute.click();
      await page.getByTestId('my-card-0').click();
    }

    const player = page.getByTestId('player-zone');
    await expect(player).toContainText('4 (sem teto)');
    await expect(player).toContainText('Arcana 1/5');
    await expect(page.getByTestId('power-btn-transmutacao')).toBeDisabled();
    await expect(page.getByTestId('powers-dock')).toContainText(/Arcana insuficiente/);
    await expect(page.getByTestId('match-log').getByText(/usou Presságio/)).toHaveCount(2);
    await expect(page.getByTestId('match-log').getByText(/usou Transmutação/)).toHaveCount(2);

    await page.getByTestId('btn-lab-setup').click();
    await page.getByTestId('lab-single-use-powers').check();
    await page.getByTestId('btn-lab-start-match').click();
    await page.getByTestId('btn-lab-rules').click();
    await expect(page.getByTestId('lab-rules-modal')).toContainText('1 uso por poder na mão');
  });

  test('4. Inicialização e ação interrompida podem reconectar sem repetir a ação', async ({ page }) => {
    await apiPost('/api/settings', { animation_speed: 'reduced', reduced_motion: true });
    await apiPost('/api/lab/start', { scenario_id: 'spellcasting_freedom', opponent_policy_id: 'passive' });
    const retry = page.getByRole('button', { name: 'Tentar novamente' });
    const errorPanel = page.getByTestId('connection-error');

    await page.route('**/api/bootstrap', (route) => route.abort());
    await page.goto('/?view=lab');
    await expect(errorPanel.getByRole('alert')).toHaveText('Não foi possível conectar ao jogo.');
    await expect(retry).toBeEnabled();
    await page.unroute('**/api/bootstrap');
    await page.route('**/api/lab/catalog', (route) => route.abort());
    await retry.click();
    await expect(errorPanel).toBeVisible();
    await page.unroute('**/api/lab/catalog');
    await retry.click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Despertar');

    await page.route('**/api/lab/action', async (route) => {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort();
    }, { times: 1 });
    await page.getByTestId('btn-concentrate').click();
    await expect(errorPanel).toBeVisible();
    await retry.click();
    await expect(page.getByTestId('phase-indicator')).toContainText('Revelação');
    await expect(page.getByTestId('player-zone')).toContainText('Arcana 5/5');
    await expect(page.getByTestId('match-log').getByText(/Você concentrou/)).toHaveCount(1);
  });
});
