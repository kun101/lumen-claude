// Server-side rendering entry (built by `vite build --ssr`, used by server/render.js). Renders a page
// to HTML with the same components the browser hydrates, from data passed in by the server.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';

import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { SIZES, imageSources, largest, variant } from './lib/image.js';

// `data` is the store's startup data ({ config, products, testimonials }) plus, on a product page,
// `productSlug` and `product` (null if there is no such product).
export function render(url, data) {
  const ssrProduct = 'productSlug' in data ? { slug: data.productSlug, product: data.product } : null;
  return renderToString(
    <StaticRouter location={url}>
      <AppProvider initialData={data} ssrProduct={ssrProduct}>
        <App />
      </AppProvider>
    </StaticRouter>,
  );
}

// Preloads for the file a <Picture> (src/components/Picture.jsx) shows at each viewport width: one per
// <source> (widest viewports first) and one for the <img>, each limited to the viewports where the
// <picture> picks that file, so the browser preloads exactly the file it then displays.
//
// With AVIF copies (`avif`), only those are preloaded, with `type="image/avif"`: browsers that support
// AVIF show them, and the others skip these preloads and load the WebP shown to them as before.
// (Preloading the WebP copies too would make AVIF browsers download both.)
function picturePreloads(src, sizes, avif = false) {
  const { sources, img } = imageSources(src, sizes, avif);
  const avifSources = sources.filter((source) => source.type === 'image/avif');
  const list = avifSources.length ? avifSources : [...sources, { media: null, srcSet: img.src }];
  const type = avifSources.length ? ' type="image/avif"' : '';
  const tags = [];
  let below = null; // the min-width of the previous (wider) source
  for (const { media, srcSet } of list) {
    const parts = [];
    if (media) parts.push(media);
    if (below) parts.push(`(not ${below})`);
    const query = parts.join(' and ');
    tags.push(`<link rel="preload" as="image" href="${srcSet}"${type}${query ? ` media="${query}"` : ''} fetchpriority="high" />`);
    below = media;
  }
  return tags.join('');
}

// Extra <head> tags for a page, placed at the top of <head>. The home page's largest element is the
// hero artwork, a CSS background the browser would only discover once the stylesheet has loaded;
// preloading it starts it with the HTML. A product page's largest element is the print's main image:
// preloaded ahead of the fonts and scripts, it is first in line for one of the browser's (at most six)
// connections to the server instead of waiting behind them.
export function head(url, data) {
  const { pathname } = new URL(url, 'http://localhost');
  if (pathname === '/' && data.config?.hero?.image) {
    const { image } = data.config.hero;
    // The same media query as the hero's styles: phones get the copy shown under the overlay, as AVIF
    // (browsers without AVIF support skip this preload and load the WebP copy from the stylesheet).
    return (
      `<link rel="preload" as="image" href="${variant(image, 'overlayAvif')}" type="image/avif" media="(max-width: 767px)" fetchpriority="high" />` +
      `<link rel="preload" as="image" href="${largest(image)}" media="(min-width: 768px)" fetchpriority="high" />`
    );
  }
  if (/^\/product\/[^/]+\/?$/.test(pathname) && data.product?.image) {
    return picturePreloads(data.product.image, SIZES.main, true);
  }
  return '';
}
