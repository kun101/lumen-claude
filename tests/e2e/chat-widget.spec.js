import { test, expect } from '@playwright/test';

// The chat widget's launcher is shown once the page has loaded; the widget itself loads when a visitor
// reaches for it (index.html), and works as before.
test('chat launcher opens the chat, and the widget then works as before', async ({ page }) => {
  await page.goto('/');
  const launcher = page.getByTestId('chat-launcher');
  await expect(launcher).toBeVisible();
  await expect(launcher).toHaveAttribute('aria-label', 'Open chat');
  expect(await page.evaluate(() => Boolean(window.Chatterly))).toBe(false);

  await launcher.click();
  await expect(page.locator('#chatterly-panel')).toBeVisible();
  await expect(page.locator('#chatterly-launcher')).toHaveCount(1);
  await expect(launcher).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => window.Chatterly.version)).toBe('5.8.0');

  await page.locator('#chatterly-panel input').fill('Do you ship to Norway?');
  await page.locator('#chatterly-panel input').press('Enter');
  await expect(page.locator('#chatterly-panel .cht-msg')).toHaveCount(3);

  await launcher.click();
  await expect(page.locator('#chatterly-panel')).toBeHidden();
});

test('chat launcher works from the keyboard', async ({ page }) => {
  await page.goto('/shop');
  const launcher = page.getByTestId('chat-launcher');
  await launcher.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#chatterly-panel')).toBeVisible();
  await expect(page.locator('#chatterly-launcher')).toBeFocused();
});
