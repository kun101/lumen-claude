// Server-side rendering of the storefront's pages.
//
// The page is rendered with the same React components the browser then hydrates (built from
// src/entry-server.jsx into dist-ssr/ by `npm run build`), and the store's startup data is inlined,
// so visitors see the page as soon as the HTML and CSS arrive instead of after the JavaScript has
// downloaded, run and fetched the data. If the server bundle is missing or rendering fails, the plain
// app shell is sent and the app renders in the browser as before.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dataVersion, getConfig, getProduct, getTestimonials, listProducts } from './api.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SSR_ENTRY = path.join(ROOT, 'dist-ssr', 'entry-server.js');

let entry;
async function loadEntry() {
  if (entry === undefined) {
    entry = fs.existsSync(SSR_ENTRY)
      ? import(pathToFileURL(SSR_ENTRY).href).catch((err) => {
          console.error('Server rendering disabled:', err);
          return null;
        })
      : Promise.resolve(null);
  }
  return entry;
}

// JSON that is safe inside a <script> element.
function inlineJSON(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// Runs before the page is first shown:
//  - puts the visitor's cart count (kept in localStorage, so unknown to the server) into the header;
//  - reveals the sections in view after the first paint and on scroll, like useReveal does once the
//    app has loaded (main.jsx removes these listeners then).
const CART_SCRIPT = `<script>(function(){try{var c=JSON.parse(localStorage.getItem('lumen-cart')||'[]'),n=0;for(var i=0;i<c.length;i++)n+=c[i].quantity;var b=document.querySelector('[data-testid="cart-count"]');if(b)b.textContent=n}catch(e){}})()</script>`;
const REVEAL_SCRIPT = `<script>(function(){function r(){var e=document.querySelectorAll('.reveal'),l=innerHeight-40,t=[],i;for(i=0;i<e.length;i++)t.push(e[i].getBoundingClientRect().top);for(i=0;i<e.length;i++)if(t[i]<l){e[i].classList.add('is-visible');e[i].style.transitionDelay=(i%4)*60+'ms'}}window.__lumenReveal=r;requestAnimationFrame(function(){requestAnimationFrame(r)});addEventListener('scroll',r);addEventListener('resize',r)})()</script>`;

// Identifies the build's index.html (which names the current asset files).
let lastTemplate = null;
let lastTemplateHash = '';
function templateVersion(template) {
  if (template !== lastTemplate) {
    lastTemplate = template;
    lastTemplateHash = crypto.createHash('sha1').update(template).digest('base64url');
  }
  return lastTemplateHash;
}

// Rendered pages are reused while the data files, the build and the minute are unchanged (the
// relative review dates and the footer year depend on the time).
const cache = new Map();
const CACHE_LIMIT = 300;

// Returns { html } (the same object while it is cached, so callers can attach derived data to it).
export async function renderPage(template, url) {
  const { pathname } = new URL(url, 'http://localhost');
  const key = `${url}\n${dataVersion()}\n${templateVersion(template)}\n${Math.floor(Date.now() / 60000)}`;
  const hit = cache.get(url);
  if (hit && hit.key === key) return hit.page;

  const data = { config: getConfig(), products: listProducts({ summary: '1' }).products, testimonials: getTestimonials().testimonials };
  const productMatch = pathname.match(/^\/product\/([^/]+)\/?$/);
  if (productMatch) {
    let slug;
    try {
      slug = decodeURIComponent(productMatch[1]);
    } catch {
      slug = productMatch[1];
    }
    data.productSlug = slug;
    data.product = getProduct(slug);
  }

  // The cart page depends entirely on the visitor's cart, so it is rendered in the browser.
  let markup = '';
  let headTags = '';
  const mod = pathname === '/cart' || pathname === '/cart/' ? null : await loadEntry();
  if (mod) {
    try {
      markup = mod.render(url, data) + CART_SCRIPT + REVEAL_SCRIPT;
      headTags = mod.head ? mod.head(url, data) : '';
    } catch (err) {
      console.error(`Server rendering failed for ${url}:`, err);
      markup = '';
    }
  }

  const root = markup ? `<div id="root" data-ssr="1">${markup}</div>` : '<div id="root"></div>';
  let html = template.replace('<div id="root"></div>', `${root}<script>window.__LUMEN_DATA__=${inlineJSON(data)}</script>`);
  // After the viewport <meta>: preloads with a `media` query must see the device's viewport.
  if (headTags) html = html.replace(/(<meta name="viewport"[^>]*>)/, `$1\n    ${headTags}`);

  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  const page = { html };
  cache.set(url, { key, page });
  return page;
}
