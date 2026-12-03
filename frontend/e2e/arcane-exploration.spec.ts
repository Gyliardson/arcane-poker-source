import { expect, test, type Page } from '@playwright/test';

async function playCurrentDuelThroughUI(page: Page) {
  await expect(page.getByTestId('game-table')).toBeVisible();
  const verdict = page.getByTestId('showdown-overlay');
  const continueBtn = verdict.getByTestId('btn-continue-after-match');

  for (let guard = 0; guard < 260; guard++) {
    if (
      (await page.getByTestId('journey-reward-screen').isVisible().catch(() => false)) ||
      (await page.getByTestId('journey-act-complete-screen').isVisible().catch(() => false)) ||
      (await page.getByTestId('journey-victory-screen').isVisible().catch(() => false)) ||
      (await page.getByTestId('journey-defeat-screen').isVisible().catch(() => false))
    ) {
      break;
    }
    if (await verdict.isVisible().catch(() => false)) {
      if (await continueBtn.isVisible().catch(() => false)) {
        await continueBtn.click();
        await page.waitForTimeout(100);
        break;
      }
      await verdict.getByTestId('btn-next-hand').click();
      await page.waitForTimeout(70);
      continue;
    }
    const reactPass = page.getByTestId('btn-react-pass');
    if (await reactPass.isVisible().catch(() => false)) {
      await reactPass.click();
      await page.waitForTimeout(50);
      continue;
    }
    const passBtn = page.getByTestId('btn-pass');
    if (await passBtn.isEnabled().catch(() => false)) {
      await passBtn.click();
      await page.waitForTimeout(50);
      continue;
    }
    await page.waitForTimeout(50);
  }
}

test.describe('Arcane Poker Goal 03 — Exploração Arcana, Crônicas, Expedições e Consolidação', () => {
  test('1. Menu limpo separa Arquivo & Dev, e Crônica I percorre mapa fixo com teclado e movimento reduzido', async ({
    page,
    request,
  }) => {
    await request.post('/api/settings', {
      data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
    });
    await request.post('/api/journey/new', { data: { seed: 202601, mode: 'chronicle' } });

    try {
      await page.setViewportSize({ width: 1366, height: 820 });
      await page.goto('/');
      await expect(page.getByTestId('main-menu')).toBeVisible();

      // Primary trio visible; labs hidden from main hero
      await expect(page.getByTestId('btn-play-expedition')).toBeVisible();
      await expect(page.getByTestId('btn-play-chronicle')).toBeVisible();
      await expect(page.getByTestId('btn-play-grimoire')).toBeVisible();
      await expect(page.getByTestId('btn-open-strategic-lab')).toHaveCount(0);
      await expect(page.getByTestId('btn-open-power-lab')).toHaveCount(0);
      await expect(page.locator('[data-testid="menu-secondary-actions"] button')).toHaveCount(3);

      // Launch Chronicle I
      await page.getByTestId('btn-play-chronicle').click();
      await expect(page.getByTestId('journey-core-screen')).toBeVisible();
      await page.locator('[data-testid^="btn-pick-core-"]').first().click();
      for (let i = 0; i < 3; i++) {
        await expect(page.getByTestId('journey-draft-screen')).toBeVisible();
        await page.locator('[data-testid^="btn-pick-starter-power-"]').first().click();
      }

      // Hand-crafted Chronicle I map
      await expect(page.getByTestId('journey-map-screen')).toBeVisible();
      await expect(page.getByTestId('arcane-map-canvas')).toHaveAttribute('data-theme', 'emerald');
      await expect(page.getByTestId('map-node-c1_gate')).toHaveAttribute('data-node-status', 'available');
      await expect(page.getByTestId('map-node-c1_guardian')).toBeVisible();

      // Keyboard navigation & Enter to travel into c1_gate
      const gateNode = page.getByTestId('map-node-c1_gate');
      await gateNode.focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowLeft');
      await expect(gateNode).toBeFocused();
      await page.keyboard.press('Enter');

      await expect(page.getByTestId('journey-prep-screen')).toBeVisible();
      await page.getByTestId('btn-journey-start-duel').click();
      await playCurrentDuelThroughUI(page);

      await expect(page.getByTestId('journey-reward-screen')).toBeVisible();
      await page.getByTestId('btn-reward-skip').click();

      // Now bifurcates to c1_prep & c1_archive! Enter c1_archive Event chamber
      await expect(page.getByTestId('journey-map-screen')).toBeVisible();
      await expect(page.getByTestId('map-node-c1_prep')).toHaveAttribute('data-node-status', 'available');
      await expect(page.getByTestId('map-node-c1_archive')).toHaveAttribute('data-node-status', 'available');
      await page.getByTestId('map-node-c1_archive').click();
      await page.getByTestId('btn-map-travel').click();

      await expect(page.getByTestId('journey-event-screen')).toBeVisible();
      // Check 4 resolutions & 0 running animations on Event chamber
      for (const [width, height] of [[1440, 900], [1366, 820], [1280, 720], [1024, 768]]) {
        await page.setViewportSize({ width, height });
        const sw = await page.evaluate(() => document.documentElement.scrollWidth);
        expect(sw).toBeLessThanOrEqual(width);
      }
      expect(
        await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length),
      ).toBe(0);
      await page.setViewportSize({ width: 1366, height: 820 });

      await page.getByTestId('btn-choose-event-estudar_mapas').click();
      await expect(page.getByTestId('journey-map-screen')).toBeVisible();
      await expect(page.getByTestId('map-outcome-banner')).toBeVisible();
    } finally {
      await request.post('/api/settings', {
        data: { animation_speed: 'normal', reduced_motion: false, muted: false },
      });
    }
  });

  test('2. Expedição valida bloqueio de nós ilegais, persistência ao recarregar e gaveta de Grimório no mapa', async ({
    page,
    request,
  }) => {
    await request.post('/api/settings', {
      data: { animation_speed: 'fast', reduced_motion: false, muted: true },
    });
    const created = await request.post('/api/journey/new', { data: { seed: 73737, mode: 'expedition' } });
    const st0 = await created.json();
    const coreId = st0.starter.core_offers[0].core_id;
    let st = await (await request.post('/api/journey/starter/core', { data: { core_id: coreId, mode: 'expedition' } })).json();
    for (let i = 0; i < 3; i++) {
      const pid = st.starter.draft_offers[0].power_id;
      st = await (await request.post('/api/journey/starter/draft', { data: { power_id: pid, mode: 'expedition' } })).json();
    }

    // Backend rejects illegal direct jump to Boss (HTTP 400)
    const illegalResp = await request.post('/api/journey/map/travel', {
      data: { node_id: st.act_map.boss_node_id, mode: 'expedition' },
    });
    expect(illegalResp.status()).toBe(400);

    try {
      await page.setViewportSize({ width: 1366, height: 820 });
      await page.goto('/?view=expedition');
      await expect(page.getByTestId('journey-map-screen')).toBeVisible();

      // Open Grimoire & Relics drawer directly from map
      await page.getByTestId('btn-map-open-grimoire').click();
      await expect(page.getByTestId('map-grimoire-drawer')).toBeVisible();
      await page.getByTestId('btn-close-map-drawer').click();
      await expect(page.getByTestId('map-grimoire-drawer')).toBeHidden();

      // Enter first available node and reload page -> state & node persistence preserved
      const firstAvailId = st.act_map.available_node_ids[0];
      const firstBtn = page.getByTestId(`map-node-${firstAvailId}`);
      const isAlreadySel = await firstBtn.evaluate((el) => el.classList.contains('selected'));
      if (!isAlreadySel) {
        await firstBtn.click();
      }
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/journey/map/travel') && r.ok()),
        page.getByTestId('btn-map-travel').click(),
      ]);

      await page.reload();
      await expect(page.getByTestId('journey-screen')).toBeVisible();
      const afterReload = await (await request.get('/api/journey/session?mode=expedition')).json();
      expect(afterReload.act_map.current_node_id).toBe(firstAvailId);
    } finally {
      await request.post('/api/settings', {
        data: { animation_speed: 'normal', reduced_motion: false, muted: false },
      });
    }
  });

  test('3. Continuidade entre Atos (Ato I -> Ato II Observatório de Âmbar), preservação da build e saída voluntária', async ({
    page,
    request,
  }) => {
    test.setTimeout(90_000);
    await request.post('/api/settings', {
      data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
    });

    const resolveMatchViaApi = async () => {
      let cur = await (await request.get('/api/journey/session?mode=expedition')).json();
      while (cur.stage === 'match' && cur.match) {
        const m = cur.match;
        if (m.is_finished) {
          cur = await (await request.post('/api/journey/match/continue', { data: { mode: 'expedition' } })).json();
          break;
        }
        if (m.awaiting_next_hand) {
          cur = await (
            await request.post('/api/journey/match/next-hand', {
              data: { hand_number: m.hand_number, decision_token: cur.grimoire_token, mode: 'expedition' },
            })
          ).json();
        } else {
          const legal: any[] = m.legal_actions || [];
          const pick = legal.find((a) => a.type === 'react_pass' || a.type === 'pass') || legal[0];
          cur = await (
            await request.post('/api/journey/match/action', {
              data: { ...pick, decision_token: cur.decision_token, mode: 'expedition' },
            })
          ).json();
        }
      }
      return cur;
    };

    // Seed 202601 deterministically clears Act I with 3/3 lives
    const created = await request.post('/api/journey/new', { data: { seed: 202601, mode: 'expedition' } });
    let st = await created.json();
    const coreId = st.starter.core_offers[0].core_id;
    st = await (await request.post('/api/journey/starter/core', { data: { core_id: coreId, mode: 'expedition' } })).json();
    for (let i = 0; i < 3; i++) {
      const pid = st.starter.draft_offers[0].power_id;
      st = await (await request.post('/api/journey/starter/draft', { data: { power_id: pid, mode: 'expedition' } })).json();
    }

    try {
      await page.setViewportSize({ width: 1366, height: 820 });
      await page.goto('/?view=expedition');
      await expect(page.getByTestId('journey-map-screen')).toBeVisible();

      // Walk Act I nodes in UI until Act Complete (synchronizing every transition on its API response)
      for (let step = 0; step < 16; step++) {
        const cur = await (await request.get('/api/journey/session?mode=expedition')).json();
        if (cur.stage === 'act_complete' || cur.stage === 'defeat') break;
        if (cur.stage === 'map') {
          await expect(page.getByTestId('journey-map-screen')).toBeVisible();
          const avail: string[] = cur.act_map.available_node_ids;
          const nonCombat = avail.find((nid) => {
            const node = cur.nodes.find((n: any) => n.node_id === nid);
            return node && !['duel', 'elite', 'challenge'].includes(node.kind);
          });
          const pickId = nonCombat || avail[0];
          const nodeBtn = page.getByTestId(`map-node-${pickId}`);
          const alreadySelected = await nodeBtn.evaluate((el) => el.classList.contains('selected'));
          if (!alreadySelected) {
            await nodeBtn.click();
          }
          await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/journey/map/travel') && r.ok()),
            page.getByTestId('btn-map-travel').click(),
          ]);
        } else if (cur.stage === 'event') {
          await expect(page.getByTestId('journey-event-screen')).toBeVisible();
          await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/journey/event/choose') && r.ok()),
            page.locator('[data-testid^="btn-choose-event-"]:not(:disabled)').first().click(),
          ]);
        } else if (cur.stage === 'merchant') {
          await expect(page.getByTestId('journey-merchant-screen')).toBeVisible();
          await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/journey/merchant/leave') && r.ok()),
            page.getByTestId('btn-merchant-leave').click(),
          ]);
        } else if (cur.stage === 'reward') {
          await expect(page.getByTestId('journey-reward-screen')).toBeVisible();
          await Promise.all([
            page.waitForResponse((r) => r.url().includes('/api/journey/reward/skip') && r.ok()),
            page.getByTestId('btn-reward-skip').click(),
          ]);
        } else if (cur.stage === 'prep') {
          await expect(page.getByTestId('journey-prep-screen')).toBeVisible();
          if (cur.prep?.is_optional_challenge) {
            await Promise.all([
              page.waitForResponse((r) => r.url().includes('/api/journey/prep/decline-challenge') && r.ok()),
              page.getByTestId('btn-decline-challenge').click(),
            ]);
          } else {
            await Promise.all([
              page.waitForResponse((r) => r.url().includes('/api/journey/prep/start-duel') && r.ok()),
              page.getByTestId('btn-journey-start-duel').click(),
            ]);
            await expect(page.getByTestId('game-table')).toBeVisible();
            await resolveMatchViaApi();
            await page.goto('/?view=expedition');
          }
        } else if (cur.stage === 'match') {
          await resolveMatchViaApi();
          await page.goto('/?view=expedition');
        }
      }

      const postAct = await (await request.get('/api/journey/session?mode=expedition')).json();
      expect(postAct.stage).toBe('act_complete');
      await expect(page.getByTestId('journey-act-complete-screen')).toBeVisible();
      await expect(page.getByTestId('btn-conclude-expedition')).toBeVisible();
      const savedGrimoire = postAct.build.grimoire_formation;

      // Advance to Act II (Observatório de Âmbar) and verify build preservation
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/journey/act/advance') && r.ok()),
        page.getByTestId('btn-advance-act').click(),
      ]);
      await expect(page.getByTestId('journey-map-screen')).toBeVisible();
      await expect(page.getByTestId('arcane-map-canvas')).toHaveAttribute('data-theme', 'amber');
      const act2 = await (await request.get('/api/journey/session?mode=expedition')).json();
      expect(act2.act_number).toBe(2);
      expect(act2.build.grimoire_formation).toEqual(savedGrimoire);

      // Verify genuine voluntary conclusion on Act Clear screen (seed 2026)
      let st2 = await (await request.post('/api/journey/new', { data: { seed: 2026, mode: 'expedition' } })).json();
      st2 = await (
        await request.post('/api/journey/starter/core', {
          data: { core_id: st2.starter.core_offers[0].core_id, mode: 'expedition' },
        })
      ).json();
      for (let i = 0; i < 3; i++) {
        st2 = await (
          await request.post('/api/journey/starter/draft', {
            data: { power_id: st2.starter.draft_offers[0].power_id, mode: 'expedition' },
          })
        ).json();
      }
      for (let g = 0; g < 24 && st2.stage !== 'act_complete' && st2.stage !== 'defeat'; g++) {
        if (st2.stage === 'map') {
          const avail: string[] = st2.act_map.available_node_ids;
          const nonC = avail.find((nid) => {
            const node = st2.nodes.find((n: any) => n.node_id === nid);
            return node && !['duel', 'elite', 'challenge'].includes(node.kind);
          });
          st2 = await (await request.post('/api/journey/map/travel', { data: { node_id: nonC || avail[0], mode: 'expedition' } })).json();
        } else if (st2.stage === 'event') {
          const ch = st2.event.choices.find((c: any) => c.enabled);
          st2 = await (await request.post('/api/journey/event/choose', { data: { choice_id: ch.choice_id, mode: 'expedition' } })).json();
        } else if (st2.stage === 'merchant') {
          st2 = await (await request.post('/api/journey/merchant/leave', { data: { mode: 'expedition' } })).json();
        } else if (st2.stage === 'reward') {
          st2 = await (await request.post('/api/journey/reward/skip', { data: { mode: 'expedition' } })).json();
        } else if (st2.stage === 'prep') {
          if (st2.prep?.is_optional_challenge) {
            st2 = await (await request.post('/api/journey/prep/decline-challenge', { data: { mode: 'expedition' } })).json();
          } else {
            st2 = await (await request.post('/api/journey/prep/start-duel', { data: { mode: 'expedition' } })).json();
          }
        } else if (st2.stage === 'match') {
          st2 = await resolveMatchViaApi();
        }
      }
      expect(st2.stage).toBe('act_complete');
      await page.goto('/?view=expedition');
      await expect(page.getByTestId('journey-act-complete-screen')).toBeVisible();
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/journey/act/conclude') && r.ok()),
        page.getByTestId('btn-conclude-expedition').click(),
      ]);
      await expect(page.getByTestId('journey-voluntary-end-screen')).toBeVisible();
      await expect(page.getByTestId('journey-personal-records')).toBeVisible();
      const rec = await (await request.get('/api/journey/records')).json();
      expect(rec.voluntary_completions).toBeGreaterThanOrEqual(1);
      expect(rec.best_acts_completed).toBeGreaterThanOrEqual(1);
    } finally {
      await request.post('/api/settings', {
        data: { animation_speed: 'normal', reduced_motion: false, muted: false },
      });
    }
  });
});
