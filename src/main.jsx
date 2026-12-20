import 'bootstrap/dist/css/bootstrap.css';
import '@fortawesome/fontawesome-free/css/all.css';
import './styles/app.css';

import React, { startTransition } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { seedProduct } from './lib/productRequest.js';

// The server renders the page and either inlines the startup data into the HTML or, with critical CSS
// inlined instead, has the page fetch it (window.__LUMEN_DATA_P__) and load the full stylesheet without
// blocking rendering; see server/render.js. Without data, the app loads it from the API as before.
function start(data) {
  if (data && 'productSlug' in data) seedProduct(data.productSlug, data.product);

  const root = document.getElementById('root');
  const app = (
    <BrowserRouter>
      <AppProvider initialData={data}>
        <App />
      </AppProvider>
    </BrowserRouter>
  );

  if (root.hasChildNodes()) {
    // Hydrating as a transition lets React split the work into short tasks and yield to the browser
    // in between (a default-priority hydration runs as one long task). The page is already visible,
    // and a click on a part that isn't hydrated yet makes React hydrate that part first.
    startTransition(() => {
      ReactDOM.hydrateRoot(root, app);
    });
    // The inline script that revealed sections before the app loaded hands over to useReveal.
    if (window.__lumenReveal) {
      window.removeEventListener('scroll', window.__lumenReveal);
      window.removeEventListener('resize', window.__lumenReveal);
    }
  } else {
    ReactDOM.createRoot(root).render(app);
  }
}

// Resolves once the full stylesheet (loaded without blocking rendering) has loaded, so the app never
// shows anything that only the full stylesheet styles before it is there.
function stylesheetLoaded() {
  const link = document.querySelector('link[data-lumen-css]');
  if (!link || link.media !== 'print') return Promise.resolve();
  return new Promise((resolve) => {
    link.addEventListener('load', resolve);
    link.addEventListener('error', resolve);
  });
}

if (window.__LUMEN_DATA_P__) {
  Promise.all([window.__LUMEN_DATA_P__.catch(() => undefined), stylesheetLoaded()]).then(([data]) => start(data));
} else {
  start(window.__LUMEN_DATA__);
}
