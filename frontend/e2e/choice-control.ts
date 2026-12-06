import { expect, type Locator, type Page } from '@playwright/test';

export async function chooseOption(page: Page, trigger: Locator, value: string) {
  await trigger.click();
  const sheet = page.locator('.choice-sheet');
  await sheet.locator(`button[data-choice-value="${value}"]`).click();
  await expect(sheet).toHaveCount(0);
}
