import { expect, test } from '@playwright/test';

test('the rival style is a keyboard-operated disclosure on the real table', async ({ page, request }, info) => {
  await expect(await request.post('/api/settings', {
    data: { animation_speed: 'reduced', reduced_motion: true, muted: true },
  })).toBeOK();
  await expect(await request.post('/api/duel/start', { data: { seed: 6247496 } })).toBeOK();
  await page.goto('/?view=duel');
  const policy = page.getByTestId('ai-policy-badge');
  const trigger = policy.getByRole('button', { name: 'Estilo' });
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await trigger.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(policy.locator('.policy-popover')).toContainText('Arcana');
  await policy.screenshot({ path: info.outputPath('rival-style.png') });
  await trigger.press('Space');
  await expect(policy.locator('.policy-popover')).toBeHidden();
});
