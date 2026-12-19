// Server-side rendering entry (built by `vite build --ssr`, used by server/render.js). Renders a page
// to HTML with the same components the browser hydrates, from data passed in by the server.
import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';

import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';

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
