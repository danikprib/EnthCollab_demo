import { expect, test } from '@playwright/test';

test.describe('Home page', () => {
  test('loads home page content cleanly @smoke', async ({ page }) => {
    await page.goto('/');

    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('body')).not.toBeEmpty();
  });
});