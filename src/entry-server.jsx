// Server-side rendering entry (built by `vite build --ssr`, used by server/render.js). Renders a page
// to HTML with the same components the browser hydrates, from data passed in by the server.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';

import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { largest, variant } from './lib/image.js';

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

// Extra <head> tags for a page. The home page's largest element is the hero artwork, a CSS background
// the browser would only discover once the stylesheet has loaded; preloading it starts it with the HTML.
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
  return '';
}
