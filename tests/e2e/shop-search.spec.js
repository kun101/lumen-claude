import { test, expect } from '@playwright/test';

// The shop's search field keeps what the visitor types in its own state and puts the search in the URL
// (`?q=`) right after (src/pages/Shop.jsx). The field, the URL and the results must always agree.

test('typing quickly on a slow phone keeps every character and searches for all of it', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/shop');
  await expect(page.getByTestId('results-count')).toHaveText('36 prints');
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  const field = page.getByTestId('search-input');
  await field.click();
  await page.keyboard.type('lagoon', { delay: 20 });
  await expect(field).toHaveValue('lagoon');
  await expect(page).toHaveURL(/[?&]q=lagoon(&|$)/);
  await expect(page.getByTestId('results-count')).not.toHaveText('36 prints');
  for (const title of await page.getByTestId('product-card').locator('.product-card-title').allTextContents()) {
    expect(title.length).toBeGreaterThan(0);
  }
  await field.press('Backspace');
  await field.press('Backspace');
  await expect(field).toHaveValue('lago');
  await expect(page).toHaveURL(/[?&]q=lago(&|$)/);
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await expect(field).toHaveValue('');
  await expect(page).not.toHaveURL(/[?&]q=/);
  await expect(page.getByTestId('results-count')).toHaveText('36 prints');
  await context.close();
});

test('"Did you mean" puts the suggestion in the search field', async ({ page }) => {
  await page.goto('/shop');
  const field = page.getByTestId('search-input');
  await field.fill('lagon');
  await expect(page.getByTestId('no-results')).toBeVisible();
  const suggestion = page.getByTestId('search-suggestion');
  const term = await suggestion.textContent();
  await suggestion.click();
  await expect(field).toHaveValue(term);
  await expect(page).toHaveURL(new RegExp(`[?&]q=${term}(&|$)`));
  await expect(page.getByTestId('product-grid')).toBeVisible();
});

test('the search field follows the URL on links and back/forward', async ({ page }) => {
  await page.goto('/shop?q=sea');
  const field = page.getByTestId('search-input');
  await expect(field).toHaveValue('sea');
  await page.locator('footer a[href="/shop?cat=abstract"]').click();
  await expect(page).toHaveURL(/\/shop\?cat=abstract$/);
  await expect(field).toHaveValue('');
  await page.goBack();
  await expect(field).toHaveValue('sea');
  await field.fill('lagoon');
  await expect(page).toHaveURL(/[?&]q=lagoon(&|$)/);
  await page.goForward();
  await expect(page).toHaveURL(/\/shop\?cat=abstract$/);
  await expect(field).toHaveValue('');
});
