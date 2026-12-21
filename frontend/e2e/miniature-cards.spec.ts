import { expect, test, type Locator } from '@playwright/test';

interface BoxMetrics {
  w: number;
  h: number;
  topRel: number;
  leftRel: number;
  rightRel: number;
  bottomRel: number;
  display: string;
}

interface CardGeometry {
  cardW: number;
  cardH: number;
  rk: BoxMetrics | null;
  cornerSuit: BoxMetrics | null;
  centerSuit: BoxMetrics | null;
  court: BoxMetrics | null;
  centerWidthRatio: number;
  rkOverlapsCenter: boolean;
  cornerSuitOverlapsCenter: boolean;
  centerOverflowsCard: boolean;
  courtOverflowsCard: boolean;
}

const ALL_SUITS_PRIVATE = [
  { id: 101, code: '7S', rank: 7, rank_label: '7', suit: 'S', label: '7S' },
  { id: 102, code: 'TH', rank: 10, rank_label: '10', suit: 'H', label: '10H' },
  { id: 103, code: 'QD', rank: 12, rank_label: 'Q', suit: 'D', label: 'QD' },
  { id: 104, code: 'AC', rank: 14, rank_label: 'A', suit: 'C', label: 'AC' },
];

const ALL_SUITS_TABLE = [
  { id: 201, code: 'KS', rank: 13, rank_label: 'K', suit: 'S', label: 'KS' },
  { id: 202, code: '8H', rank: 8, rank_label: '8', suit: 'H', label: '8H' },
  { id: 203, code: 'JD', rank: 11, rank_label: 'J', suit: 'D', label: 'JD' },
  { id: 204, code: '9C', rank: 9, rank_label: '9', suit: 'C', label: '9C' },
];

async function measureCards(locator: Locator): Promise<CardGeometry[]> {
  return locator.evaluateAll((cards) =>
    cards.map((card) => {
      const cardRect = card.getBoundingClientRect();
      const rkEl = card.querySelector('.card-corner .rk');
      const cornerSuitEl = card.querySelector('.card-corner-suit');
      const centerSuitEl = card.querySelector('.card-center-suit img');
      const courtEl = card.querySelector('.card-court-watermark');

      const boxOf = (el: Element | null): BoxMetrics | null => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          w: Number(r.width.toFixed(2)),
          h: Number(r.height.toFixed(2)),
          topRel: Number((r.top - cardRect.top).toFixed(2)),
          leftRel: Number((r.left - cardRect.left).toFixed(2)),
          rightRel: Number((r.right - cardRect.left).toFixed(2)),
          bottomRel: Number((r.bottom - cardRect.top).toFixed(2)),
          display: cs.display,
        };
      };

      const overlaps = (a: BoxMetrics | null, b: BoxMetrics | null): boolean => {
        if (!a || !b || a.display === 'none' || b.display === 'none' || a.w === 0 || b.w === 0) {
          return false;
        }
        return (
          a.leftRel < b.rightRel &&
          a.rightRel > b.leftRel &&
          a.topRel < b.bottomRel &&
          a.bottomRel > b.topRel
        );
      };

      const overflows = (b: BoxMetrics | null): boolean => {
        if (!b || b.display === 'none' || b.w === 0) return false;
        return b.leftRel < 0 || b.topRel < 0 || b.rightRel > cardRect.width || b.bottomRel > cardRect.height;
      };

      const rk = boxOf(rkEl);
      const cornerSuit = boxOf(cornerSuitEl);
      const centerSuit = boxOf(centerSuitEl);
      const court = boxOf(courtEl);

      return {
        cardW: Number(cardRect.width.toFixed(2)),
        cardH: Number(cardRect.height.toFixed(2)),
        rk,
        cornerSuit,
        centerSuit,
        court,
        centerWidthRatio: centerSuit ? Number((centerSuit.w / cardRect.width).toFixed(3)) : 0,
        rkOverlapsCenter: overlaps(rk, centerSuit),
        cornerSuitOverlapsCenter: overlaps(cornerSuit, centerSuit),
        centerOverflowsCard: overflows(centerSuit),
        courtOverflowsCard: overflows(court),
      };
    }),
  );
}

test.describe('Miniature card proportional suit sizing', () => {
  test('discard details miniatures render all four suits proportionally without overlap on desktop and mobile', async ({
    page,
    request,
  }) => {
    await expect(
      await request.post('/api/settings', {
        data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
      }),
    ).toBeOK();
    await expect(await request.post('/api/duel/start', { data: { seed: 6247496 } })).toBeOK();

    await page.route('**/api/*/session', async (route) => {
      const resp = await route.fetch();
      const json = await resp.json();
      if (json?.match) {
        json.match.me.discarded_private = ALL_SUITS_PRIVATE;
        json.match.board.public_discard = ALL_SUITS_TABLE;
      }
      await route.fulfill({ response: resp, json });
    });

    for (const vp of [
      { width: 1366, height: 820 },
      { width: 1280, height: 720 },
      { width: 390, height: 844 },
      { width: 320, height: 700 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/?view=duel');
      await page.getByTestId('btn-discards').click();
      const popover = page.getByTestId('discards-popover');
      await expect(popover).toBeVisible();

      const cards = await measureCards(popover.locator('.playing-card'));
      expect(cards).toHaveLength(8);
      for (const card of cards) {
        expect(card.cardW).toBe(28);
        expect(card.cardH).toBe(39);
        expect(card.centerSuit).not.toBeNull();
        expect(card.centerSuit!.w).toBe(12);
        expect(card.centerSuit!.h).toBe(12);
        expect(card.centerWidthRatio).toBeLessThanOrEqual(0.45);
        expect(card.cornerSuit).toBeNull();
        expect(card.rkOverlapsCenter).toBe(false);
        expect(card.centerOverflowsCard).toBe(false);
        expect(card.courtOverflowsCard).toBe(false);
      }

      await page.keyboard.press('Escape');
      await expect(popover).toBeHidden();

      // Confirm normal table cards preserve their exact canonical proportions.
      const normalCards = await measureCards(
        page.locator('[data-testid="player-zone"] .playing-card:has(.card-center-suit)'),
      );
      expect(normalCards.length).toBeGreaterThan(0);
      const isCompactDesktop = vp.height <= 780 && vp.width >= 1020;
      for (const card of normalCards) {
        expect(card.cardW).toBe(isCompactDesktop ? 68 : 80);
        expect(card.cardH).toBe(isCompactDesktop ? 96 : 112);
        expect(card.centerSuit!.w).toBe(isCompactDesktop ? 24 : 32);
        expect(card.rkOverlapsCenter).toBe(false);
        expect(card.cornerSuitOverlapsCenter).toBe(false);
      }
    }
  });

  test('mobile showdown and desktop codex small cards maintain proportional suit sizing without overlap', async ({
    page,
    request,
  }) => {
    await expect(
      await request.post('/api/settings', {
        data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
      }),
    ).toBeOK();
    await expect(await request.post('/api/duel/start', { data: { seed: 6247496 } })).toBeOK();

    await page.setViewportSize({ width: 1366, height: 820 });
    await page.goto('/?view=duel');

    for (let i = 0; i < 40; i++) {
      if (await page.getByTestId('showdown-overlay').isVisible().catch(() => false)) break;
      if (await page.getByTestId('reaction-banner').isVisible().catch(() => false)) {
        await page.getByTestId('btn-react-pass').click().catch(() => {});
      } else if (await page.getByTestId('btn-pass').isEnabled().catch(() => false)) {
        await page.getByTestId('btn-pass').click().catch(() => {});
      }
      await page.waitForTimeout(120);
    }

    const overlay = page.getByTestId('showdown-overlay');
    await expect(overlay).toBeVisible();

    // Desktop showdown small cards stay at canonical 60x84 / 24x24.
    const desktopShowdown = await measureCards(overlay.locator('.playing-card.sm'));
    expect(desktopShowdown.length).toBeGreaterThan(0);
    for (const card of desktopShowdown) {
      expect(card.cardW).toBe(60);
      expect(card.cardH).toBe(84);
      expect(card.centerSuit!.w).toBe(24);
      expect(card.rkOverlapsCenter).toBe(false);
      expect(card.cornerSuitOverlapsCenter).toBe(false);
    }

    // Mobile showdown small cards scale proportionally without rank or corner-suit overlap.
    for (const vp of [
      { width: 390, height: 844 },
      { width: 320, height: 700 },
    ]) {
      await page.setViewportSize(vp);
      const mobileShowdown = await measureCards(overlay.locator('.playing-card.sm'));
      expect(mobileShowdown.length).toBeGreaterThan(0);
      for (const card of mobileShowdown) {
        expect(card.centerWidthRatio).toBeLessThanOrEqual(0.42);
        expect(card.rkOverlapsCenter).toBe(false);
        expect(card.cornerSuitOverlapsCenter).toBe(false);
        expect(card.centerOverflowsCard).toBe(false);
        expect(card.courtOverflowsCard).toBe(false);
      }
    }

    // Desktop Codex small cards remain canonical 60x84 / 24x24.
    await page.setViewportSize({ width: 1366, height: 820 });
    await page.goto('/');
    await page.getByTestId('btn-open-codex').click();
    const codex = page.getByTestId('codex-modal');
    await expect(codex).toBeVisible();
    await codex.getByRole('tab').nth(1).click();
    const referenceCards = codex.getByTestId('codex-hand-reference').locator('.vc-hand-row').first().locator('.playing-card.sm');
    await expect(referenceCards).toHaveCount(5);
    const codexCards = await measureCards(referenceCards);
    expect(codexCards).toHaveLength(5);
    for (const card of codexCards) {
      expect(card.cardW).toBe(60);
      expect(card.cardH).toBe(84);
      expect(card.centerSuit!.w).toBe(24);
      expect(card.rkOverlapsCenter).toBe(false);
      expect(card.cornerSuitOverlapsCenter).toBe(false);
    }
  });
});
