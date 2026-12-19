import express from 'express';
import compression from 'compression';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import api from './api.js';
import { pageDataFor, renderPage } from './render.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');

const app = express();
app.disable('etag');
app.disable('x-powered-by');

// ---------------------------------------------------------------------------
// Caching
//
// Customers used to see stale carts and prices after deploys, so nothing that can change between
// deploys may be served from a cache without asking the server first:
//  - API responses (prices, stock, cart totals) are never stored.
//  - HTML and other files with stable names are revalidated on every use (ETag, 304 when unchanged).
//  - Only build output under /assets/, whose file names contain a content hash, is cached for good.
// ---------------------------------------------------------------------------

const IMMUTABLE = 'public, max-age=31536000, immutable';
const REVALIDATE = 'no-cache';

// Responses with dynamic bodies (API JSON) are compressed on the fly.
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  next();
}, compression({ threshold: 1024 }), api);

// ---------------------------------------------------------------------------
// Static files: compressed once with Brotli/gzip and kept in memory.
// ---------------------------------------------------------------------------

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};
const COMPRESSIBLE = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt', '.ttf', '.otf', '.webmanifest']);

const cache = new Map(); // absolute path -> { mtimeMs, size, entry }

// A precompressed copy is used only if it was written after the file itself.
function readIfFresh(file, original) {
  const stat = statFile(file);
  return stat && stat.mtimeMs >= original.mtimeMs ? fs.readFileSync(file) : null;
}

function load(file, stat) {
  const hit = cache.get(file);
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.entry;
  const ext = path.extname(file).toLowerCase();
  const body = fs.readFileSync(file);
  const entry = {
    type: TYPES[ext] || 'application/octet-stream',
    etag: `"${crypto.createHash('sha1').update(body).digest('base64url').slice(0, 27)}"`,
    body,
  };
  if (COMPRESSIBLE.has(ext) && body.length > 1024) {
    // `npm run build` writes Brotli and gzip versions next to the files (scripts/compress-dist.mjs).
    // Anything without them is compressed here, at a lower Brotli level that is fast enough per request.
    entry.br = readIfFresh(`${file}.br`, stat) || zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
    entry.gzip = readIfFresh(`${file}.gz`, stat) || zlib.gzipSync(body, { level: 6 });
  }
  cache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, entry });
  return entry;
}

function send(req, res, entry, cacheControl) {
  res.set('Cache-Control', cacheControl);
  res.set('Content-Type', entry.type);
  res.set('ETag', entry.etag);
  if (entry.br) res.vary('Accept-Encoding');
  if (req.fresh) return res.status(304).end();

  let body = entry.body;
  if (entry.br) {
    // Brotli whenever the browser accepts it: `acceptsEncodings('br', 'gzip')` would follow the
    // browser's own order ("gzip, deflate, br, zstd" in Chrome) and always pick the larger gzip.
    const accepted = req.acceptsEncodings();
    const encoding = accepted.includes('br') || accepted.includes('*') ? 'br' : accepted.includes('gzip') ? 'gzip' : 'identity';
    if (encoding === 'br') body = entry.br;
    else if (encoding === 'gzip') body = entry.gzip;
    if (body !== entry.body) res.set('Content-Encoding', encoding);
  }
  res.set('Content-Length', String(body.length));
  if (req.method === 'HEAD') return res.end();
  return res.end(body);
}

function statFile(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() ? stat : null;
  } catch {
    return null;
  }
}

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let pathname;
  try {
    pathname = decodeURIComponent(req.path);
  } catch {
    return next();
  }
  if (pathname.includes('\0')) return next();
  const file = path.join(DIST, path.normalize(pathname));
  if (!file.startsWith(DIST + path.sep) || path.basename(file).startsWith('.') || /\.(br|gz)$/.test(file)) return next();
  const stat = statFile(file);
  if (!stat) return next();
  const cacheControl = pathname.startsWith('/assets/') ? IMMUTABLE : REVALIDATE;
  return send(req, res, load(file, stat), cacheControl);
});

// The startup data of a server-rendered page, which the page fetches to hand over to the app (see
// render.js). `path` is the page's path; `v` the version the page was rendered with. A response to the
// current version never changes, so it is cached for good; anything else is revalidated.
const dataEntries = new Map();
app.get('/page-data.json', (req, res) => {
  const pagePath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!pagePath.startsWith('/') || pagePath.startsWith('//')) return res.status(400).json({ error: 'Invalid path' });
  const { json, version } = pageDataFor(pagePath);
  let entry = dataEntries.get(version);
  if (!entry) {
    const body = Buffer.from(json);
    entry = {
      type: TYPES['.json'],
      etag: `"${version}"`,
      body,
      br: zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } }),
      gzip: zlib.gzipSync(body, { level: 6 }),
    };
    if (dataEntries.size >= 300) dataEntries.delete(dataEntries.keys().next().value);
    dataEntries.set(version, entry);
  }
  return send(req, res, entry, req.query.v === version ? IMMUTABLE : REVALIDATE);
});

// Every other route is a page of the single-page app: rendered on the server (see render.js) and then
// taken over by the app in the browser. Pages are compressed once per rendered version.
app.get('/{*path}', async (req, res, next) => {
  try {
    const file = path.join(DIST, 'index.html');
    const template = load(file, fs.statSync(file)).body.toString('utf8');
    const page = await renderPage(template, req.originalUrl);
    if (!page.entry) {
      const body = Buffer.from(page.html);
      page.entry = {
        type: TYPES['.html'],
        etag: `"${crypto.createHash('sha1').update(body).digest('base64url').slice(0, 27)}"`,
        body,
        br: zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length } }),
        gzip: zlib.gzipSync(body, { level: 6 }),
      };
    }
    send(req, res, page.entry, REVALIDATE);
  } catch (err) {
    next(err);
  }
});

export default app;
