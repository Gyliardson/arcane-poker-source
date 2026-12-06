import { expect, test } from '@playwright/test';

test('a rejected next hand is announced inside the verdict and can be retried', async ({ page, request }) => {
  await expect(await request.post('/api/settings', { data: {
    animation_speed: 'reduced', reduced_motion: true, muted: true,
  } })).toBeOK();
  try {
    await expect(await request.post('/api/grimoire/start', { data: {
      seed: 40, open_reproduction: true, opponent_policy_id: 'passive',
      p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
    } })).toBeOK();
    await page.goto('/?view=grimoire');
    for (let phase = 0; phase < 5; phase++) await page.getByTestId('btn-pass').click();
    const verdict = page.getByRole('dialog', { name: /venceu|empatada|empatou/i });
    await expect(verdict).toBeVisible();
    const saved = () => request.get('/api/grimoire/session').then(response => response.json());
    const before = await saved();
    expect(before.match.awaiting_next_hand).toBe(true);
    const advance = verdict.getByTestId('btn-next-hand');
    await page.route('**/api/grimoire/next-hand', route => route.fulfill({
      status: 409, json: { message_key: 'errors.invalidCommand' },
    }), { times: 1 });
    await advance.press('Enter');
    const alert = verdict.getByRole('alert');
    await expect(alert).toHaveText('Confira suas escolhas e tente novamente.');
    await expect(advance).toBeEnabled();
    expect((await saved()).match).toEqual(before.match);
    await page.keyboard.press('Escape');
    await expect(verdict).toBeVisible();
    await advance.press('Enter');
    await expect(verdict).toHaveCount(0);
    expect((await saved()).match.hand_number).toBe(before.match.hand_number + 1);
  } finally {
    await expect(await request.post('/api/settings', { maxRetries: 1, data: {
      animation_speed: 'normal', reduced_motion: false, muted: false,
    } })).toBeOK();
  }
});
