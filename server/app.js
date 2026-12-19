import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import api from './api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, '..', 'dist');

const app = express();

// Customers were seeing stale carts and prices after deploys, so caching is
// switched off for every response until we have time to look into it properly.
app.disable('etag');
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, max-age=0');
  next();
});

app.use('/api', api);

app.use(express.static(DIST, { etag: false, lastModified: false, cacheControl: false, index: false }));

// Single-page app: every other route is rendered in the browser.
app.get('/{*path}', (req, res) => {
  const html = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  res.type('html').send(html);
});

export default app;
