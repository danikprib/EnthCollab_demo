import { expect, test } from '@playwright/test';

test.describe('App & layout', () => {
  test('renders app shell without console or page errors @smoke', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto('/');

    await expect(page.getByTestId('app-header')).toBeVisible();
    await expect(page.getByTestId('app-logo')).toBeVisible();
    await expect(page.locator('footer')).toBeVisible();

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});