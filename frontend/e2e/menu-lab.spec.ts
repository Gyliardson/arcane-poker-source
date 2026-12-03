import { expect, test } from '@playwright/test';

const RESOLUTIONS = [
  { name: '1914x915', width: 1914, height: 915 },
  { name: '1366x820', width: 1366, height: 820 },
  { name: '1024x768', width: 1024, height: 768 },
] as const;

const PROPOSALS = ['a', 'b', 'c'] as const;

test.describe('Goal 07.2A — Menu Art-Direction Lab', () => {
  test('official menu remains default and lab switcher toggles between Atual, A, B, C', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('main-menu')).toBeVisible();

    // Accessible through existing Arquivo & Dev modal
    await page.getByTestId('btn-open-dev-hub').click();
    await expect(page.getByTestId('btn-open-menu-lab')).toBeVisible();
    await page.getByTestId('btn-close-dev-hub').click();

    // Isolated lab route with switcher bar and keyboard shortcuts 1-4 + H
    await page.goto('/?view=menulab&p=a');
    await expect(page.getByTestId('menu-lab-bar')).toBeVisible();
    await expect(page.getByTestId('menu-proposal-a')).toBeVisible();

    await page.getByTestId('menu-lab-tab-b').click();
    await expect(page.getByTestId('menu-proposal-b')).toBeVisible();

    await page.getByTestId('menu-lab-tab-c').click();
    await expect(page.getByTestId('menu-proposal-c')).toBeVisible();

    await page.getByTestId('menu-lab-tab-current').click();
    await expect(page.getByTestId('legacy-main-menu')).toBeVisible();

    // Keyboard shortcuts: 2->A, 3->B, 4->C, H toggles chrome
    await page.keyboard.press('2');
    await expect(page.getByTestId('menu-proposal-a')).toBeVisible();
    await page.keyboard.press('3');
    await expect(page.getByTestId('menu-proposal-b')).toBeVisible();
    await page.keyboard.press('4');
    await expect(page.getByTestId('menu-proposal-c')).toBeVisible();

    await page.keyboard.press('h');
    await expect(page.getByTestId('menu-lab-bar')).toBeHidden();
    await expect(page.getByTestId('menu-lab-peek')).toBeVisible();
    await page.keyboard.press('h');
    await expect(page.getByTestId('menu-lab-bar')).toBeVisible();
  });

  test('proposals A, B, C have zero overflow, zero overlap, full-viewport balance and block text selection', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));

    for (const res of RESOLUTIONS) {
      await page.setViewportSize({ width: res.width, height: res.height });
      for (const prop of PROPOSALS) {
        await page.goto(`/?view=menulab&p=${prop}&chrome=0`);
        await expect(page.getByTestId(`menu-proposal-${prop}`)).toBeVisible();
        await page.waitForTimeout(300);

        const metrics = await page.evaluate((p) => {
          const iw = window.innerWidth;
          const ih = window.innerHeight;
          const hOverflow = Math.max(0, document.documentElement.scrollWidth - iw);
          const vOverflow = Math.max(0, document.documentElement.scrollHeight - ih);
          const ids = [
            'btn-play-expedition',
            'btn-play-chronicle',
            'btn-play-grimoire',
            'btn-open-codex',
            'btn-open-settings',
            'btn-open-dev-hub',
          ];
          const boxes = ids.map((id) => {
            const el = document.querySelector(`[data-testid="${id}"]`);
            if (!el) return { id, missing: true, left: 0, top: 0, right: 0, bottom: 0, userSelect: '' };
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            return {
              id,
              missing: false,
              left: r.left,
              top: r.top,
              right: r.right,
              bottom: r.bottom,
              userSelect: cs.userSelect || cs.webkitUserSelect || '',
            };
          });
          const overlaps: string[] = [];
          for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
              const a = boxes[i];
              const b = boxes[j];
              const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
              const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
              if (ox > 4 && oy > 4) overlaps.push(`${a.id}<>${b.id}`);
            }
          }
          const root = document.querySelector(`[data-testid="menu-proposal-${p}"]`)!;
          const rr = root.getBoundingClientRect();
          return {
            iw,
            ih,
            hOverflow,
            vOverflow,
            boxes,
            overlaps,
            rootWidth: Math.round(rr.width),
            rootLeft: Math.round(rr.left),
          };
        }, prop);

        expect(metrics.hOverflow, `${prop}@${res.name} hOverflow`).toBe(0);
        expect(metrics.vOverflow, `${prop}@${res.name} vOverflow`).toBe(0);
        expect(metrics.overlaps, `${prop}@${res.name} overlaps`).toEqual([]);
        expect(metrics.rootLeft, `${prop}@${res.name} full bleed left`).toBe(0);
        expect(metrics.rootWidth, `${prop}@${res.name} full viewport width`).toBeGreaterThanOrEqual(res.width - 2);

        for (const box of metrics.boxes) {
          expect(box.missing, `${prop}@${res.name} ${box.id} exists`).toBe(false);
          expect(box.left, `${prop}@${res.name} ${box.id} left`).toBeGreaterThanOrEqual(-2);
          expect(box.top, `${prop}@${res.name} ${box.id} top`).toBeGreaterThanOrEqual(-2);
          expect(box.right, `${prop}@${res.name} ${box.id} right`).toBeLessThanOrEqual(res.width + 2);
          expect(box.bottom, `${prop}@${res.name} ${box.id} bottom`).toBeLessThanOrEqual(res.height + 2);
          expect(box.userSelect, `${prop}@${res.name} ${box.id} user-select`).toBe('none');
        }
      }
    }

    expect(errors).toEqual([]);
  });

  test('Movimento Reduzido runs zero CSS animations and navigates immediately across A, B, C', async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 820 },
      reducedMotion: 'reduce',
    });
    const page = await context.newPage();

    for (const prop of PROPOSALS) {
      await page.goto(`/?view=menulab&p=${prop}&chrome=0`);
      await expect(page.getByTestId(`menu-proposal-${prop}`)).toBeVisible();
      await page.waitForTimeout(250);
      const running = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
      expect(running, `${prop} running CSS animations under reduced motion`).toBe(0);
    }

    // Functional navigation from Proposal C -> Grimoire (setup or active match), Proposal B -> Expedition, Proposal A -> Chronicle
    await page.goto('/?view=menulab&p=c&chrome=0');
    await page.getByTestId('btn-play-grimoire').click();
    await expect(
      page.locator('[data-testid="grimoire-setup"], [data-testid="game-table"], .grimoire-shell, .strategic-lab-shell').first(),
    ).toBeVisible();

    await page.goto('/?view=menulab&p=b&chrome=0');
    await page.getByTestId('btn-play-expedition').click();
    await expect(page.locator('.journey-root').first()).toBeVisible();

    await page.goto('/?view=menulab&p=a&chrome=0');
    await page.getByTestId('btn-play-chronicle').click();
    await expect(page.locator('.journey-root').first()).toBeVisible();

    await context.close();
  });
});
