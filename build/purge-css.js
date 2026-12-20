// Vite plugin (build only): removes CSS rules that can never match anything the store renders, and
// subsets the Font Awesome icon fonts to the icons that are left.
//
// The stylesheet bundles all of Bootstrap and all of Font Awesome (~2,000 icon classes), but the
// store uses a small part of each. PurgeCSS keeps every rule whose class names, ids, element names
// and attributes appear in the app's source (src/, index.html and the third-party scripts in
// public/vendor/, which add markup of their own), so nothing that can appear on a page changes.
// Rules that never apply are dropped, so the remaining rules cascade exactly as before.
//
// After purging, the `--fa:"\f290"`-style declarations that remain name the icons that can appear;
// the Font Awesome font files are cut down to those glyphs (same outlines, same metrics) and renamed
// by content hash. Everything runs at build time without network access.
import crypto from 'node:crypto';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PurgeCSS } from 'purgecss';

const require = createRequire(import.meta.url);

const CONTENT = ['index.html', 'src/**/*.{js,jsx}', 'public/vendor/**/*.js'];

// Class names that the source builds from parts at runtime and so can't be found literally.
const SAFELIST = [];

// Preloads for the icon fonts of the three styles the store uses (`fa-solid`, `fa-regular`, `fa-brands`),
// after the brand fonts' preloads. The browser requests a font found through CSS at the highest
// priority, ahead of the page's largest image, which on a phone network then waited for one of the
// six connections to the server to come free. A preloaded font is requested at the same (high)
// priority as the image, in document order, so the image (preloaded before them) goes first. Each
// preload names its style (`data-lumen-icons`): server/render.js keeps only those a page uses.
const ICON_STYLES = { solid: /^fa-solid-900-/, regular: /^fa-regular-400-/, brands: /^fa-brands-400-/ };
function preloadIconFonts(html, fileNames) {
  const tags = Object.entries(ICON_STYLES).flatMap(([style, pattern]) => {
    const file = fileNames.find((name) => pattern.test(name));
    return file ? [`<link rel="preload" href="/assets/${file}" as="font" type="font/woff2" crossorigin data-lumen-icons="${style}" />`] : [];
  });
  if (!tags.length) return html;
  const fontPreloads = [...html.matchAll(/<link rel="preload"[^>]* as="font"[^>]*>/g)];
  const at = fontPreloads.length ? fontPreloads.at(-1).index + fontPreloads.at(-1)[0].length : html.indexOf('</head>');
  return `${html.slice(0, at)}\n    ${tags.join('\n    ')}${html.slice(at)}`;
}

export default function purgeCss() {
  return {
    name: 'lumen-purge-css',
    apply: (_config, { command, isSsrBuild }) => command === 'build' && !isSsrBuild,
    enforce: 'post',
    async generateBundle(_options, bundle) {
      const cssAssets = Object.values(bundle).filter((f) => f.type === 'asset' && f.fileName.endsWith('.css'));
      const codepoints = new Set();
      for (const asset of cssAssets) {
        const [result] = await new PurgeCSS().purge({
          content: CONTENT,
          css: [{ raw: String(asset.source) }],
          safelist: SAFELIST,
          fontFace: false,
          keyframes: false,
          variables: false,
        });
        asset.source = result.css;
        // The minifier writes icon code points either as escapes ("\f290") or as the characters.
        for (const m of result.css.matchAll(/--fa:\s*"(\\[0-9a-f]+|[^"\\])"/gi)) {
          codepoints.add(m[1].startsWith('\\') ? parseInt(m[1].slice(1), 16) : m[1].codePointAt(0));
        }
      }

      // Subset the Font Awesome fonts to the icons still referenced.
      const subsetFont = require('subset-font');
      const text = String.fromCodePoint(...codepoints);
      const renames = new Map();
      for (const [fileName, file] of Object.entries(bundle)) {
        if (file.type !== 'asset' || !/\/fa-[a-z0-9-]+-[\w-]+\.woff2$/.test(fileName)) continue;
        const source = await subsetFont(Buffer.from(file.source), text, { targetFormat: 'woff2' });
        const hash = crypto.createHash('sha256').update(source).digest('base64url').slice(0, 8);
        const newName = fileName.replace(/-[\w-]{8}\.woff2$/, `-${hash}.woff2`);
        delete bundle[fileName];
        this.emitFile({ type: 'asset', fileName: newName, source });
        renames.set(path.basename(fileName), path.basename(newName));
      }
      // Rename the changed stylesheets by their new content too (they're cached as immutable), and
      // point the HTML and scripts at the new names.
      for (const asset of cssAssets) {
        let css = String(asset.source);
        for (const [from, to] of renames) css = css.split(from).join(to);
        const hash = crypto.createHash('sha256').update(css).digest('base64url').slice(0, 8);
        const newName = asset.fileName.replace(/-[\w-]{8}\.css$/, `-${hash}.css`);
        delete bundle[asset.fileName];
        this.emitFile({ type: 'asset', fileName: newName, source: css });
        renames.set(path.basename(asset.fileName), path.basename(newName));
      }
      for (const file of Object.values(bundle)) {
        const isHtml = file.type === 'asset' && file.fileName.endsWith('.html');
        if (!isHtml && file.type !== 'chunk') continue;
        let text = isHtml ? String(file.source) : file.code;
        for (const [from, to] of renames) text = text.split(from).join(to);
        if (isHtml) file.source = preloadIconFonts(text, [...renames.values()]);
        else file.code = text;
      }
      if (!Object.keys(bundle).some((f) => f.endsWith('.html'))) this.error('index.html was not in the bundle yet');
    },
  };
}
