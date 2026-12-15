import { expect, type Page } from '@playwright/test';

export async function acceptTerms(page: Page) {
  await page.getByRole('checkbox', {
    name: /Declaro ter 18 anos ou mais|I declare that I am 18 or older|Declaro que tengo 18 años o más/,
  }).check();
  await page.getByRole('button', { name: /Aceitar os Termos e jogar|Accept the Terms and play|Aceptar los Términos y jugar/ }).click();
  await expect(page.locator('#institutional-title')).toHaveCount(0);
}
