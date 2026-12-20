import { test, expect } from '@playwright/test';
import { formatPrice } from '../../src/lib/format.js';

// formatPrice is an Intl-free port of en-US USD currency formatting (src/lib/format.js): its output
// must stay exactly Intl's, in Node and in the browser.
const VALUES = [0, -0, 0.005, 0.015, 0.045, 1.005, 2.675, 4.35, 0.1 + 0.2, 12.5, 45, 65, 89.99, 100, 999.995, 1234.5, 98765.43, -5, -0.004, 5e-7, -5e-7, 1e20, 1e21, NaN, Infinity];
for (let i = -2000; i <= 200000; i += 7) VALUES.push(i / 100);
for (let i = 0; i < 20000; i += 3) VALUES.push(i / 1000);

test('formatPrice matches Intl.NumberFormat (Node)', () => {
  const intl = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
  for (const value of VALUES) expect(formatPrice(value), String(value)).toBe(intl.format(value));
});

test('formatPrice matches Intl.NumberFormat (browser)', async ({ page }) => {
  await page.goto('/');
  const expected = await page.evaluate((values) => {
    const intl = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    return values.map((v) => intl.format(v));
  }, VALUES);
  expect(VALUES.map((v) => formatPrice(v))).toEqual(expected);
});
