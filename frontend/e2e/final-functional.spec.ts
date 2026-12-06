import { expect, test } from '@playwright/test';

test('Codex scroll keeps the tabs, filters, close action and frame corners on the same surface', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [width, height, locale] of [[320, 568, 'pt-BR'], [390, 844, 'es-419'], [3440, 1440, 'en']] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.evaluate(locale => localStorage.setItem('arcane_poker_locale', locale), locale);
    await page.reload();
    const trigger = page.getByTestId('btn-open-codex');
    await trigger.click();
    const modal = page.getByTestId('codex-modal');
    const panel = modal.getByRole('tabpanel');
    const filters = modal.locator('.codex-filter-row');
    const header = modal.locator('header');
    const before = (await header.boundingBox())!.y;
    await panel.evaluate(node => { node.scrollTop = node.scrollHeight; });
    const scrolled = await panel.evaluate(node => node.scrollTop);
    if (width < 600) expect(scrolled).toBeGreaterThan(0);
    expect(Math.abs((await header.boundingBox())!.y - before)).toBeLessThan(3);
    await expect(filters).toBeInViewport();
    await expect(modal.getByRole('tablist')).toBeInViewport();
    expect(await modal.evaluate(node => {
      const close = node.querySelector('header button')!;
      const { x, y, width, height } = close.getBoundingClientRect();
      return close.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    })).toBe(true);
    const activeTab = modal.getByRole('tab', { selected: true });
    await activeTab.press('ArrowRight');
    await expect(modal.getByRole('tab').nth(1)).toBeFocused();
    await expect(modal.getByRole('tab').nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(filters).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(modal).toHaveCount(0);
    await expect(trigger).toBeFocused();
  }
});

test('language picker keeps its parent modal and supports confirmation and cancellation at compact width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByTestId('btn-open-settings').click();
  const language = page.getByTestId('settings-language');
  await language.press('Enter');
  const options = page.locator('.choice-sheet');
  const selected = options.getByRole('button', { pressed: true });
  await expect(selected).toHaveAttribute('lang', 'pt-BR');
  await selected.press('End');
  await expect(options.locator('[lang="es-419"]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(language).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await language.press('Space');
  await options.locator('[lang="en"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
  await expect(language).toBeFocused();
});
