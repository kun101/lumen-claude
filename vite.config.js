import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import webfonts from './build/webfonts.js';
import purgeCss from './build/purge-css.js';
import paintFirst from './build/paint-first.js';

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), webfonts(), purgeCss(), paintFirst()],
  build: {
    outDir: 'dist',
    // Minified for visitors; source maps keep production issues debuggable (browsers only fetch
    // them when the developer tools are open).
    minify: true,
    cssMinify: true,
    sourcemap: true,
    assetsInlineLimit: 0,
    // public/ is served from dist/; the server bundle doesn't need its own copy.
    copyPublicDir: !isSsrBuild,
    chunkSizeWarningLimit: 10000,
  },
  // The server-side rendering bundle (dist-ssr/, see server/render.js) includes its dependencies, so
  // it runs on its own wherever the server does.
  ssr: { noExternal: true },
  server: {
    // `npm run dev` serves the UI; run `npm run build && npm start` in another terminal for the API.
    proxy: { '/api': 'http://localhost:3000' },
  },
}));
