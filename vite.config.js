import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import webfonts from './build/webfonts.js';
import purgeCss from './build/purge-css.js';

export default defineConfig({
  plugins: [react(), webfonts(), purgeCss()],
  build: {
    outDir: 'dist',
    // Minified for visitors; source maps keep production issues debuggable (browsers only fetch
    // them when the developer tools are open).
    minify: true,
    cssMinify: true,
    sourcemap: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 10000,
  },
  server: {
    // `npm run dev` serves the UI; run `npm run build && npm start` in another terminal for the API.
    proxy: { '/api': 'http://localhost:3000' },
  },
});
