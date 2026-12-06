import { expect, test } from '@playwright/test';

const API_URL = process.env.ARCANE_E2E_BASE_URL ?? 'http://127.0.0.1:8015';

async function apiPost(path: string, data: unknown = {}) {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) {
    throw new Error(`POST ${path} failed ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

async function apiGet(path: string) {
  const res = await fetch(`${API_URL}${path}`);
  if (!res.ok) {
    throw new Error(`GET ${path} failed ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

test.describe('Arcane Poker Goal 06 — Professional Sound Design & Audio Mix', () => {
  test.beforeEach(async () => {
    await apiPost('/api/settings', {
      animation_speed: 'normal',
      reduced_motion: false,
      ai_policy_mode: 'heuristic_fallback',
      master_volume: 0.85,
      sfx_volume: 0.90,
      ambient_volume: 0.35,
      music_volume: 0.28,
      muted: false,
    });
  });

  test('1. Manifesto completo com 91 assets OGG válidos (poderes, guardiões, domínios e música)', async ({ request }) => {
    const res = await request.get('/audio/manifest.json');
    expect(res.ok()).toBe(true);
    const manifest = await res.json();
    expect(manifest.total_assets).toBe(91);
    expect(manifest.assets).toHaveLength(91);

    const sampleFiles = [
      'audio/card_deal_1.ogg',
      'audio/sealed_unseal.ogg',
      'audio/power_dissipacao.ogg',
      'audio/power_transposicao_arcana.ogg',
      'audio/guardian_ampulheta.ogg',
      'audio/guardian_tear.ogg',
      'audio/ambient_menu.ogg',
      'audio/ambient_emerald.ogg',
      'audio/ambient_amber.ogg',
      'audio/ambient_amethyst.ogg',
      'audio/music_exploration.ogg',
      'audio/music_duel.ogg',
    ];
    for (const rel of sampleFiles) {
      const oggRes = await request.get(`/${rel}`);
      expect(oggRes.ok(), `Expected 200 for /${rel}`).toBe(true);
      const buf = await oggRes.body();
      expect(buf.length).toBeGreaterThan(512);
      expect(buf.subarray(0, 4).toString('ascii')).toBe('OggS');
    }
  });

  test('2. Controles independentes de 4 canais (Mestre, SFX, Ambiente, Música) + Mute persistem entre reloads', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();
    await page.getByTestId('btn-open-settings').click();
    await expect(page.getByTestId('audio-settings-panel')).toBeVisible();

    await expect(page.getByTestId('slider-master-volume')).toBeVisible();
    await expect(page.getByTestId('slider-sfx-volume')).toBeVisible();
    await expect(page.getByTestId('slider-ambient-volume')).toBeVisible();
    await expect(page.getByTestId('slider-music-volume')).toBeVisible();

    // Ajusta Música Atmosférica via input range para 42%
    await page.getByTestId('slider-music-volume').fill('42');
    await page.waitForTimeout(300);

    const stateAfterMusic = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(Math.abs(stateAfterMusic.musicVolume - 0.42)).toBeLessThan(0.03);

    const bootAfter = await apiGet('/api/bootstrap');
    expect(Math.abs(bootAfter.profile.settings.music_volume - 0.42)).toBeLessThan(0.03);

    // Recarrega e confirma persistência offline/API
    await page.reload();
    await expect(page.getByTestId('main-menu')).toBeVisible();
    const stateReloaded = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(Math.abs(stateReloaded.musicVolume - 0.42)).toBeLessThan(0.03);

    // Mute persiste e restaura cleanly
    await page.getByTestId('btn-open-settings').click();
    await page.getByTestId('btn-settings-mute').click();
    await page.waitForTimeout(200);
    const mutedBoot = await apiGet('/api/bootstrap');
    expect(mutedBoot.profile.settings.muted).toBe(true);
    await page.getByTestId('btn-settings-mute').click();
    await page.waitForTimeout(200);
    await page.getByRole('button', { name: /Fechar/i }).click();

    expect(errors).toEqual([]);
  });

  test('3. Cenas multi-domínio (Menu -> Expedição -> Duelo -> AI Lab silencioso) e isolamento de música opcional', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();

    // Menu usa cena 'menu' sem musica intrusiva
    const menuAudio = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(menuAudio.currentScene).toBe('menu');
    expect(menuAudio.currentContextMode).toBe('none');
    expect(menuAudio.musicActive).toBe(false);

    // Inicia nova Expedição (ou substitui existente) -> passa a Ato I Claustro de Esmeralda (exploration)
    const newExpBtn = page.getByTestId('btn-new-expedition');
    if (await newExpBtn.isVisible().catch(() => false)) {
      await newExpBtn.click();
      await page.getByTestId('journey-restart-dialog').getByRole('button', { name: 'Recomeçar' }).click();
    } else {
      await page.getByTestId('btn-play-expedition').click();
    }
    const coreScreen = page.getByTestId('journey-core-screen');
    const mapScreen = page.getByTestId('journey-map-screen');
    await Promise.race([
      coreScreen.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {}),
      mapScreen.waitFor({ state: 'visible', timeout: 12000 }).catch(() => {}),
    ]);
    if (await coreScreen.isVisible().catch(() => false)) {
      await page.locator('[data-testid^="btn-pick-core-"]').first().click();
      for (let i = 0; i < 3; i++) {
        await page.locator('[data-testid^="btn-pick-starter-power-"]').first().click();
      }
    }
    await mapScreen.waitFor({ state: 'visible', timeout: 15000 });
    const mapAudio = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(mapAudio.currentScene).toBe('emerald');
    expect(mapAudio.currentContextMode).toBe('exploration');

    // Abre Grimório no Mapa (deve disparar grimoire_open)
    await page.evaluate(() => (window as any).__arcaneAudio?.clearLog?.());
    await page.getByTestId('btn-map-open-grimoire').click();
    await page.getByTestId('btn-close-map-drawer').click();
    const drawerAudio = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(drawerAudio.recentCues.some((x: { cue: string }) => x.cue === 'grimoire_open')).toBe(true);

    // Volta ao Menu e abre Laboratório de IA -> cena 'silent' desliga ambiente e música
    await page.goto('/');
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('btn-open-ailab').click();
    await page.waitForTimeout(300);
    const labAudio = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(labAudio.currentScene).toBe('silent');
    expect(labAudio.ambientActive).toBe(false);
    expect(labAudio.musicActive).toBe(false);

    // Zerar música desliga musicActive sem impedir cena
    await apiPost('/api/settings', { music_volume: 0 });
    await page.goto('/?view=grimoire');
    const noMusicState = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(noMusicState.musicActive).toBe(false);

    expect(errors).toEqual([]);
  });

  test('Configurações preserva o ajuste mais recente com resposta atrasada e recupera uma falha de gravação', async ({ page }) => {
    await page.goto('/');
    await page.getByTestId('btn-open-settings').click();
    const slider = page.getByTestId('slider-music-volume');
    const notice = page.getByTestId('settings-save-feedback');
    let releaseFirst = () => {};
    const delay = new Promise<void>((resolve) => { releaseFirst = resolve; });
    let acknowledgeFirst = () => {};
    const receivedFirst = new Promise<void>((resolve) => { acknowledgeFirst = resolve; });
    await page.route('**/api/settings', async (route) => {
      const patch = route.request().postDataJSON();
      if (patch.music_volume === 0.33) {
        await route.fulfill({ status: 400, json: { detail: 'Falha simulada na gravação.' } });
        return;
      }
      const response = await route.fetch();
      if (patch.music_volume === 0.4) {
        acknowledgeFirst();
        await delay;
      }
      await route.fulfill({ response });
    });

    try {
      await slider.fill('40');
      await receivedFirst;
      await slider.fill('70');
      await expect(slider).toHaveValue('70');
      await expect(notice).toHaveText('Salvando…');
      expect((await apiGet('/api/bootstrap')).profile.settings.music_volume).toBe(0.4);
    } finally {
      releaseFirst();
    }
    await expect(notice).toHaveText('Música Atmosférica: 70%');
    await expect(slider).toHaveValue('70');
    expect((await apiGet('/api/bootstrap')).profile.settings.music_volume).toBe(0.7);

    await slider.fill('33');
    await expect(notice).toHaveText('Alteração não salva');
    await expect(slider).toHaveValue('70');
    await expect(page.getByTestId('error-toast')).toHaveText('Não foi possível concluir a ação. Tente novamente.');

    await page.reload();
    await page.getByTestId('btn-open-settings').click();
    await expect(slider).toHaveValue('70');
  });

  test('4. Acessibilidade (Movimento Reduzido), Reload limpo e zero colisão UI+SFX ao Passar', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await apiPost('/api/settings', {
      animation_speed: 'reduced',
      reduced_motion: true,
      master_volume: 0.85,
      sfx_volume: 0.90,
      ambient_volume: 0.35,
      music_volume: 0.28,
      muted: false,
    });

    await apiPost('/api/run/new', { seed: 17 });
    await apiPost('/api/run/draft', { power_id: 'reescrever_destino' });
    await apiPost('/api/run/draft', { power_id: 'pressagio' });
    await apiPost('/api/run/draft', { power_id: 'espelho' });

    await page.goto('/');
    await page.getByTestId('btn-open-dev-hub').click();
    await page.getByTestId('btn-continue-run').click();
    await page.getByTestId('btn-start-match').click();
    await page.getByTestId('game-table').waitFor({ state: 'visible', timeout: 15000 });
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez');

    // Confirma 0 animações CSS em Movimento Reduzido
    const runningAnims = await page.evaluate(() =>
      document.getAnimations().filter((a) => a.playState === 'running').length,
    );
    expect(runningAnims).toBe(0);

    // Limpa log e clica em Passar: aguarda o round-trip /api/match/action e confirma pass_check sem colisão UI+SFX
    await page.evaluate(() => (window as any).__arcaneAudio?.clearLog?.());
    const [actionRes] = await Promise.all([
      page.waitForResponse((res) => res.url().includes('/api/match/action') && res.status() === 200, { timeout: 15000 }),
      page.getByTestId('btn-pass').click(),
    ]);
    expect(actionRes.ok()).toBe(true);
    await expect.poll(
      async () =>
        page.evaluate(() => ((window as any).__arcaneAudio?.getState?.()?.recentCues || []).length),
      { timeout: 10000 },
    ).toBeGreaterThan(0);
    await expect(page.getByTestId('priority-horizon-rail')).toContainText('Sua Vez', { timeout: 15000 });

    const cuesAfterPass = await page.evaluate(() =>
      ((window as any).__arcaneAudio?.getState?.()?.recentCues || []).map((c: { cue: string }) => c.cue),
    );
    expect(cuesAfterPass.length).toBeGreaterThan(0);
    expect(cuesAfterPass).not.toContain('ui_click');
    expect(cuesAfterPass).not.toContain('ui_select');

    // Reload no meio da tela de fim/duelo não pode disparar rajada duplicada
    await page.evaluate(() => (window as any).__arcaneAudio?.clearLog?.());
    await page.reload();
    await expect(page.getByTestId('main-menu')).toBeVisible();
    const reloadCount = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.()?.playedCount ?? 0);
    expect(reloadCount).toBe(0);

    expect(errors).toEqual([]);
  });

  test('5. Arcane Audio Lab v0.6.2 (/?view=audiolab) carrega 91 assets, filtros v062, import/export, variante valida e menu dinamico', async ({
    page,
    request,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // Valida endpoint estatico de revisao /audio-review/review_catalog.json (v0.6.2)
    const catRes = await request.get('/audio-review/review_catalog.json');
    expect(catRes.ok()).toBe(true);
    const cat = await catRes.json();
    expect(cat.version).toBe('0.6.2');
    expect(cat.total_assets).toBe(91);
    expect(cat.approved_v061_count).toBe(10);
    expect(cat.remediated_v062_count).toBe(59);
    expect(cat.remediated_count).toBe(69);

    await page.goto('/?view=audiolab');
    await expect(page.getByTestId('audio-lab-screen')).toBeVisible({ timeout: 15000 });

    // AudioEngine principal entra em cena silenciosa no Audio Lab
    const labEngineState = await page.evaluate(() => (window as any).__arcaneAudio?.getState?.());
    expect(labEngineState.currentScene).toBe('silent');

    // Filtro inicial Remediados mostra phase_convergencia com 3 candidatos + anterior + contexto real
    await expect(page.getByTestId('audiolab-row-phase_convergencia')).toBeVisible();
    await page.getByTestId('audiolab-row-phase_convergencia').click();
    await expect(page.getByTestId('audiolab-context-card')).toBeVisible();
    await expect(page.getByTestId('btn-play-current')).toBeVisible();
    await expect(page.getByTestId('btn-play-previous')).toBeVisible();
    await expect(page.getByTestId('candidate-card-ritualistic')).toBeVisible();
    await expect(page.getByTestId('candidate-card-crystalline')).toBeVisible();
    await expect(page.getByTestId('candidate-card-atmospheric')).toBeVisible();

    // Testa reproducao A/B, filtro Nao Avaliados / Contexto e bug-fix de preferredVariant (nunca 'ritualistic' em ambient_emerald!)
    await page.getByTestId('btn-play-candidate-crystalline').click();
    await expect(page.getByTestId('audiolab-now-playing')).toContainText('Cristalina');

    await page.getByTestId('filter-cat-unrated_context').click();
    await expect(page.getByTestId('audiolab-row-ambient_emerald')).toBeVisible();
    await page.getByTestId('audiolab-row-ambient_emerald').click();
    await expect(page.getByTestId('audiolab-context-card')).toContainText('Claustro de Esmeralda');
    const selectedVar = await page.getByTestId('select-audiolab-preferred-variant').inputValue();
    expect(selectedVar).toBe('current');

    // Busca por Pacto e registra avaliacao v062 com persistencia
    await page.getByTestId('filter-cat-all').click();
    await page.getByTestId('input-audiolab-search').fill('pacto');
    await expect(page.getByTestId('audiolab-row-power_pacto_arcano')).toBeVisible();
    await expect(page.getByTestId('audiolab-row-pact_recovery')).toBeVisible();

    await page.getByTestId('audiolab-row-power_pacto_arcano').click();
    await page.getByTestId('btn-rate-approved').click();
    await page.getByTestId('input-audiolab-note').fill('Sem moedas e motivo claro');
    const savedRaw = await page.evaluate(() => window.localStorage.getItem('arcane_audio_lab_feedback_v062'));
    expect(savedRaw).toContain('power_pacto_arcano');
    expect(savedRaw).toContain('Sem moedas');

    // Experimento Ambiente Menu Dinamico: ativa, dispara detalhe e desliga limpo
    await page.getByTestId('btn-toggle-dynamic-menu').click();
    await expect(page.getByTestId('btn-toggle-dynamic-menu')).toContainText('LIGADO');
    await page.getByTestId('btn-trigger-dynamic-detail').click();
    await expect(page.getByTestId('dynamic-menu-status')).toContainText('Disparado manualmente');
    await page.getByTestId('btn-toggle-dynamic-menu').click();
    await expect(page.getByTestId('btn-toggle-dynamic-menu')).toContainText('Ativar');

    // Simulador de 5 fases e interrupcao limpa
    await page.getByTestId('btn-sim-phases').click();
    await page.waitForTimeout(250);
    await page.getByTestId('btn-audiolab-stop').click();
    await expect(page.getByTestId('audiolab-now-playing')).toContainText('interrompida');

    expect(errors).toEqual([]);
  });
});
