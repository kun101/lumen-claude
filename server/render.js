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

const CACHE_LIMIT = 300;

// The startup data for a page ({ config, products, testimonials }, plus `productSlug` and `product` on a
// product page).
function pageData(pathname) {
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
  return data;
}

const hashOf = (text) => crypto.createHash('sha1').update(text).digest('base64url').slice(0, 16);

// The startup data as served by GET /page-data.json (see app.js): { json, version }.
const dataCache = new Map();
export function pageDataFor(url) {
  const { pathname } = new URL(url, 'http://localhost');
  const key = `${pathname}\n${dataVersion()}`;
  let hit = dataCache.get(pathname);
  if (!hit || hit.key !== key) {
    const json = inlineJSON(pageData(pathname));
    hit = { key, value: { json, version: hashOf(json) } };
    if (dataCache.size >= CACHE_LIMIT) dataCache.delete(dataCache.keys().next().value);
    dataCache.set(pathname, hit);
  }
  return hit.value;
}

// ---------------------------------------------------------------------------------------------------
// Critical CSS
//
// The build's stylesheet (~10 kB compressed) used to block the first paint: the browser had to fetch it
// after the HTML, one more round trip on a phone network. A server-rendered page now carries, inline,
// only the rules that can apply to its own markup (PurgeCSS keeps every rule whose class names, ids,
// element names and attributes occur in the page, in their original order, including media queries),
// and the full stylesheet is loaded without blocking rendering. main.jsx starts the app only once the
// full stylesheet has loaded, so everything the app shows afterwards is styled exactly as before. The
// full stylesheet repeats the inlined rules in the same order, so the cascade is unchanged.
// ---------------------------------------------------------------------------------------------------

const STYLESHEET = /<link rel="stylesheet"( crossorigin)? href="(\/assets\/[^"]+\.css)">/;
// Classes the inline scripts add before the app runs (REVEAL_SCRIPT, the promotion banner in index.html).
const SAFELIST = ['is-visible', 'promo-dismissed'];
const cssFiles = new Map();
const criticalCache = new Map();

function readCss(href) {
  if (!cssFiles.has(href)) {
    const file = path.join(ROOT, 'dist', href);
    cssFiles.set(href, fs.readFileSync(file, 'utf8').replace(/\/\*# sourceMappingURL=[^*]*\*\/\s*$/, ''));
  }
  return cssFiles.get(href);
}

// What a page's markup can match, for PurgeCSS: element names, class names (from `class` attributes),
// ids (from `id` attributes) and attribute names and values. Text, scripts and styles can't match a
// selector, so they don't count (with every word of the page counted as a possible class name, the
// critical CSS also carried rules for words in its copy, such as `.placeholder` or `code`).
const TAG = /<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
const ATTRIBUTE = /([^\s=/>"']+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+)))?/g;
function selectorsIn(html) {
  const tags = new Set();
  const classes = new Set(SAFELIST);
  const ids = new Set();
  const names = new Set();
  const values = new Set();
  const markup = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, (m, tag) => (tag ? `<${tag.toLowerCase()}>` : ''));
  for (const [, tag, attributes] of markup.matchAll(TAG)) {
    tags.add(tag.toLowerCase());
    for (const [, rawName, v1, v2, v3] of attributes.matchAll(ATTRIBUTE)) {
      const name = rawName.toLowerCase();
      const value = v1 ?? v2 ?? v3;
      names.add(name);
      if (value === undefined) continue;
      values.add(value);
      const tokens = value.split(/\s+/).filter(Boolean);
      for (const token of tokens) values.add(token);
      if (name === 'class') for (const token of tokens) classes.add(token);
      else if (name === 'id') ids.add(value);
    }
  }
  const sorted = (set) => [...set].sort();
  return { tags: sorted(tags), classes: sorted(classes), ids: sorted(ids), attributes: { names: sorted(names), values: sorted(values) }, undetermined: [] };
}

// Removes the @font-face rules of font families that no remaining rule names. (PurgeCSS keeps them
// all, see below; a family that can be used is still named somewhere in the remaining CSS.)
function dropUnusedFontFaces(css) {
  const FONT_FACE = /@font-face\{[^}]*\}/g;
  const rest = css.replace(FONT_FACE, '');
  return css.replace(FONT_FACE, (rule) => {
    const family = rule.match(/font-family:\s*(?:"([^"]+)"|'([^']+)'|([^;}]+))/);
    const name = family && (family[1] || family[2] || family[3]).trim();
    return !name || rest.includes(name) ? rule : '';
  });
}

// Resolves to the rules of the stylesheet at `href` that can apply to `html`, or null if they can't be
// determined (the page then loads the stylesheet as a normal, render-blocking one).
function criticalCss(href, html) {
  const selectors = selectorsIn(html);
  const key = `${href}\n${hashOf(JSON.stringify(selectors))}`;
  let hit = criticalCache.get(key);
  if (!hit) {
    hit = (async () => {
      const css = readCss(href);
      const { PurgeCSS } = await import('purgecss');
      const [result] = await new PurgeCSS().purge({
        content: [{ raw: 'page', extension: 'page' }],
        extractors: [{ extensions: ['page'], extractor: () => selectors }],
        css: [{ raw: css }],
        safelist: { standard: SAFELIST, variables: [/^--fa/] },
        // Font Awesome names its fonts through custom properties, which PurgeCSS can't follow, so its
        // custom properties and all @font-face rules are kept here (unused ones are removed after).
        fontFace: false,
        keyframes: true,
        variables: true,
      });
      return dropUnusedFontFaces(result.css).replace(/<\/style/gi, '<\\/style');
    })().catch((err) => {
      console.error('Critical CSS disabled:', err);
      return null;
    });
    if (criticalCache.size >= CACHE_LIMIT) criticalCache.delete(criticalCache.keys().next().value);
    criticalCache.set(key, hit);
  }
  return hit;
}

// The build preloads the icon fonts of each Font Awesome style (build/purge-css.js). A page keeps the
// preloads of the styles its markup uses (class `fa-solid`, `fa-regular` or `fa-brands`); a page
// rendered in the browser (the cart) keeps none and loads the fonts it needs from the stylesheet.
const ICON_PRELOAD = /\s*<link rel="preload"[^>]* data-lumen-icons="([a-z]+)"[^>]*>/g;
function pruneIconPreloads(html, markup) {
  return html.replace(ICON_PRELOAD, (tag, style) => (markup && new RegExp(`class="[^"]*\\bfa-${style}\\b`).test(markup) ? tag : ''));
}

// Rendered pages are reused while the data files, the build and the minute are unchanged (the
// relative review dates and the footer year depend on the time).
const cache = new Map();

// Returns { html } (the same object while it is cached, so callers can attach derived data to it).
export async function renderPage(template, url) {
  const { pathname } = new URL(url, 'http://localhost');
  const key = `${url}\n${dataVersion()}\n${templateVersion(template)}\n${Math.floor(Date.now() / 60000)}`;
  const hit = cache.get(url);
  if (hit && hit.key === key) return hit.page;

  const data = pageData(pathname);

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

  let html;
  const stylesheet = markup ? template.match(STYLESHEET) : null;
  if (stylesheet) {
    // The page is complete without the data, which the app needs only to take over (hydrate): it is
    // fetched in parallel (GET /page-data.json), keeping the HTML small enough for the first round trip.
    const { version } = pageDataFor(url);
    const dataUrl = `/page-data.json?path=${encodeURIComponent(pathname)}&v=${version}`;
    const loader = `<script>window.__LUMEN_DATA_P__=fetch(${JSON.stringify(dataUrl)},{priority:'low'}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json()});window.__LUMEN_DATA_P__.catch(function(){})</script>`;
    headTags = headTags ? `${headTags}\n    ${loader}` : loader;
    html = template.replace('<div id="root"></div>', () => `<div id="root" data-ssr="1">${markup}</div>`);
    const critical = await criticalCss(stylesheet[2], html);
    if (critical !== null) {
      const [tag, crossorigin = '', href] = stylesheet;
      const deferred = `<link rel="stylesheet"${crossorigin} href="${href}" media="print" onload="this.media='all'" data-lumen-css>`;
      html = html.replace(tag, () => `<style>${critical}</style>${deferred}<noscript>${tag}</noscript>`);
    }
  } else {
    const root = markup ? `<div id="root" data-ssr="1">${markup}</div>` : '<div id="root"></div>';
    html = template.replace('<div id="root"></div>', () => `${root}<script>window.__LUMEN_DATA__=${inlineJSON(data)}</script>`);
  }
  html = pruneIconPreloads(html, markup);
  // After the viewport <meta>: preloads with a `media` query must see the device's viewport.
  if (headTags) html = html.replace(/(<meta name="viewport"[^>]*>)/, (m) => `${m}\n    ${headTags}`);

  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value);
  const page = { html };
  cache.set(url, { key, page });
  return page;
}
