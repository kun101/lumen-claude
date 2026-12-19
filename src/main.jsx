import 'bootstrap/dist/css/bootstrap.css';
import '@fortawesome/fontawesome-free/css/all.css';
import './styles/app.css';

import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';

import App from './App.jsx';
import { AppProvider } from './context/AppContext.jsx';
import { seedProduct } from './lib/productRequest.js';

// The server inlines the startup data (and usually the rendered page) into the HTML; see
// server/render.js. Without it, the app loads the data from the API as before.
const data = window.__LUMEN_DATA__;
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
  ReactDOM.hydrateRoot(root, app);
  // The inline script that revealed sections before the app loaded hands over to useReveal.
  if (window.__lumenReveal) {
    window.removeEventListener('scroll', window.__lumenReveal);
    window.removeEventListener('resize', window.__lumenReveal);
  }
} else {
  ReactDOM.createRoot(root).render(app);
}
