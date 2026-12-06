import { expect, test } from '@playwright/test';
import { chooseOption } from './choice-control';

test('the medallion picker owns focus, swaps with keyboard or pointer, and submits once', async ({ page, request }) => {
  const response = await request.post('/api/grimoire/start', { data: {
    open_reproduction: true,
    seed: 40,
    opponent_policy_id: 'passive',
    p0_powers: ['pacto_arcano', 'marca_do_destino', 'dissipacao', 'escudo_arcano', 'oraculo', 'ancora'],
  } });
  await expect(response).toBeOK();
  const saved = await response.json();
  await page.goto('/?view=grimoire');
  const setup = page.getByTestId('grimoire-setup');
  const openSetup = page.getByTestId('btn-duel-grimoire');
  await expect(setup.or(openSetup).first()).toBeVisible();
  if (!(await setup.isVisible())) await openSetup.click();

  const slots = setup.getByTestId(/^grimoire-power-/);
  const formation = () => slots.evaluateAll(elements => elements.map(node => node.getAttribute('data-choice-value')));
  const initial = await formation();
  expect(initial).toHaveLength(6);
  const trigger = setup.locator('.vh-plate-medallion-trigger').first();
  const picker = page.locator('.vh-medallion-picker-sheet');
  await trigger.press('Enter');
  await expect(picker).toBeVisible();
  expect(await picker.evaluate(node => node.closest('dialog:modal') !== document.querySelector('[data-testid="grimoire-setup"]'))).toBe(true);
  await expect.poll(() => picker.evaluate(node => node.contains(document.activeElement))).toBe(true);
  await slots.first().evaluate(node => (node as HTMLElement).focus());
  await expect.poll(() => picker.evaluate(node => node.contains(document.activeElement))).toBe(true);

  const dialog = page.getByRole('dialog', { name: 'Fixo 1' });
  await expect(dialog).toBeVisible();
  const close = dialog.getByRole('button', { name: 'Fechar', exact: true });
  const last = picker.locator('.vh-picker-item').last();
  await close.press('Shift+Tab');
  await expect(picker.getByRole('button', { pressed: true })).toBeFocused();
  await page.keyboard.press('End');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(await formation()).toEqual(initial);

  if (initial[1] !== 'marca_do_destino') {
    await chooseOption(page, slots.nth(1), 'marca_do_destino');
  }
  const original = await formation();
  const equipped = original.indexOf('marca_do_destino');
  expect(equipped).toBeGreaterThanOrEqual(0);
  const chosenSlot = equipped === 0 ? 1 : 0;
  const chosenTrigger = setup.locator('.vh-plate-medallion-trigger').nth(chosenSlot);
  await chosenTrigger.press('Enter');
  await page.locator('.vh-medallion-picker-sheet').getByRole('button', { name: /Marca do Destino/i }).press('Enter');
  const swapped = [...original];
  [swapped[equipped], swapped[chosenSlot]] = [swapped[chosenSlot], swapped[equipped]];
  expect(await formation()).toEqual(swapped);
  await expect(chosenTrigger).toHaveAccessibleName(/Marca do Destino/i);
  await expect(chosenTrigger).toBeFocused();

  await chooseOption(page, slots.nth(chosenSlot), swapped[equipped]!);
  expect(await formation()).toEqual(original);
  const start = setup.getByRole('button', { name: /Iniciar duelo/i });
  const payloads: string[][] = [];
  await page.route('**/api/grimoire/start', route => {
    payloads.push(route.request().postDataJSON().p0_powers);
    return route.fulfill({ status: 409, json: { message_key: 'errors.invalidCommand' } });
  });
  await start.press('Enter');
  const alert = setup.getByRole('alert');
  await expect(alert).toHaveText('Confira suas escolhas e tente novamente.');
  const colors = await alert.evaluate(node => [
    getComputedStyle(node).color,
    getComputedStyle(node.closest('.vh-dossier-folio')!).backgroundColor,
  ]);
  const luminance = (color: string) => {
    const [r, g, b] = color.match(/\d+/g)!.slice(0, 3).map(channel => {
      const value = Number(channel) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [dark, light] = colors.map(luminance).sort((a, b) => a - b);
  expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(4.5);
  expect(payloads).toEqual([original]);
  expect((await (await request.get('/api/grimoire/session')).json()).match).toEqual(saved.match);
});

test.describe('compact medallion picker', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 320, height: 568 } });

  for (const [locale, slot] of [['en', 'Reserve 2'], ['es-419', 'Reserva 2']]) {
    test('the last option is reachable by touch in ' + locale, async ({ page }) => {
      await page.addInitScript(lang => localStorage.setItem('arcane_poker_locale', lang), locale);
      await page.goto('/?view=grimoire');
      const setup = page.getByTestId('grimoire-setup');
      const openSetup = page.getByTestId('btn-duel-grimoire');
      await expect(setup.or(openSetup).first()).toBeVisible();
      if (!(await setup.isVisible())) await openSetup.click();
      const trigger = setup.getByRole('button', { name: new RegExp('^' + slot + ' ·|^' + slot + ':|^' + slot + ' —') });
      await trigger.tap();
      const modal = page.getByRole('dialog', { name: slot, exact: true });
      await expect(modal).toBeVisible();
      await expect(modal.getByRole('button', { pressed: true })).toHaveCount(1);
      const last = modal.locator('.vh-picker-item').last();
      await last.scrollIntoViewIfNeeded();
      const bounds = (await last.boundingBox())!;
      expect(bounds.x).toBeGreaterThanOrEqual(0);
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(320);
      await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
      await expect(modal).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.tap();
      await expect(modal).toBeVisible();
      await page.touchscreen.tap(2, 2);
      await expect(modal).toHaveCount(0);
      await expect(trigger).toBeFocused();
    });
  }
});
