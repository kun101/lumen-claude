import { test, expect } from '@playwright/test';

// Every image's natural size (what the browser reports for the file it shows) is at least twice its
// displayed size, so it is sharp on 2x screens. The masters are 1200 px wide, so images shown wider
// than 600 px (the product page from 768 px, the carousel from 1400 px) are capped at the master.
const CART = [{ productId: 'p01', slug: 'amber-bloom', title: 'Amber Bloom', artist: 'Mara Ilves', image: '/images/products/amber-bloom.png', size: 'A3', price: 36, quantity: 1 }];

for (const viewport of [{ width: 412, height: 915 }, { width: 1280, height: 900 }]) {
  test.describe(`images at ${viewport.width} px, 2x`, () => {
    test.use({ viewport, deviceScaleFactor: 2 });
    for (const path of ['/', '/shop', '/product/amber-bloom', '/cart']) {
      test(`${path} shows every image at 2x`, async ({ page }) => {
        await page.addInitScript((cart) => localStorage.setItem('lumen-cart', JSON.stringify(cart)), CART);
        await page.goto(path);
        await page.evaluate(async () => {
          for (let y = 0; y < document.body.scrollHeight; y += 300) {
            window.scrollTo(0, y);
            await new Promise((r) => setTimeout(r, 30));
          }
        });
        await page.waitForLoadState('networkidle');
        const blurry = await page.evaluate(async () => {
          const images = [...document.images].filter((i) => i.clientWidth > 0);
          await Promise.all(images.map((i) => i.decode().catch(() => {})));
          return images
            .filter((i) => i.naturalWidth < Math.min(2 * i.clientWidth, 1200) - 0.5)
            .map((i) => `${i.currentSrc} is ${i.naturalWidth}px wide for ${i.clientWidth}px`);
        });
        expect(blurry).toEqual([]);
      });
    }
  });
}
