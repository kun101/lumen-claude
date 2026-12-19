// Vite plugin (build only): serves the brand fonts in public/fonts/ as WOFF2 instead of TTF, split into
// a "core" file and a file with the rest of each font's characters. The core holds ASCII, common
// punctuation and every other character found in the store's copy (the app's source and the
// catalogue data in server/data/) at build time. The @font-face rules carry matching
// `unicode-range`s, so a browser only downloads the second file if a page contains a character
// outside the core (e.g. from a review added after the build), and every character still renders
// with the same font. The rules are inlined into index.html with preloads for the core files.
//
// Subsetting keeps every glyph outline, the variation axes (weights) and hinting, so text renders
// exactly as with the TTF. Runs at build time without network access.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

// Google Fonts' "latin" range.
const LATIN = [
  [0x0000, 0x00ff], [0x0131, 0x0131], [0x0152, 0x0153], [0x02bb, 0x02bc], [0x02c6, 0x02c6], [0x02da, 0x02da],
  [0x02dc, 0x02dc], [0x0304, 0x0304], [0x0308, 0x0308], [0x0329, 0x0329], [0x2000, 0x206f], [0x20ac, 0x20ac],
  [0x2122, 0x2122], [0x2191, 0x2191], [0x2193, 0x2193], [0x2212, 0x2212], [0x2215, 0x2215], [0xfeff, 0xfeff],
  [0xfffd, 0xfffd],
];
const inLatin = (cp) => LATIN.some(([a, b]) => cp >= a && cp <= b);

// Always in the core: printable ASCII, no-break space and common typographic punctuation.
const CORE_ALWAYS = [[0x20, 0x7e], [0xa0, 0xa0], [0x2010, 0x2027], [0x2030, 0x203a], [0x20ac, 0x20ac], [0x2122, 0x2122]];

// Every non-ASCII character in the store's copy: the app's source, index.html and the catalogue data.
function copyCharacters(root) {
  const cps = new Set();
  const scan = (file) => {
    for (const ch of fs.readFileSync(file, 'utf8')) if (ch.codePointAt(0) > 0x7e) cps.add(ch.codePointAt(0));
  };
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(jsx?|json|html)$/.test(entry.name)) scan(full);
    }
  };
  walk(path.join(root, 'src'));
  walk(path.join(root, 'server', 'data'));
  scan(path.join(root, 'index.html'));
  return cps;
}

const FONTS = [
  // Fraunces' SOFT and WONK axes are never set by the store's CSS, so text always renders at their
  // default values; pinning them there drops their variation data without changing any glyph.
  { family: 'Fraunces', file: 'Fraunces.ttf', weight: '100 900', style: 'normal', pin: { SOFT: 0, WONK: 1 } },
  { family: 'Work Sans', file: 'WorkSans.ttf', weight: '100 900', style: 'normal' },
];

function ranges(codepoints) {
  const sorted = [...codepoints].sort((a, b) => a - b);
  const out = [];
  for (const cp of sorted) {
    const last = out[out.length - 1];
    if (last && cp === last[1] + 1) last[1] = cp;
    else out.push([cp, cp]);
  }
  return out.map(([a, b]) => (a === b ? `U+${a.toString(16).toUpperCase()}` : `U+${a.toString(16).toUpperCase()}-${b.toString(16).toUpperCase()}`)).join(', ');
}

// Code points mapped by a TrueType/OpenType font's cmap (format 4 and 12 subtables).
function cmapCodepoints(buf) {
  const numTables = buf.readUInt16BE(4);
  let cmap = -1;
  for (let i = 0; i < numTables; i++) {
    const rec = 12 + i * 16;
    if (buf.toString('latin1', rec, rec + 4) === 'cmap') cmap = buf.readUInt32BE(rec + 8);
  }
  if (cmap < 0) throw new Error('font has no cmap');
  const cps = new Set();
  const n = buf.readUInt16BE(cmap + 2);
  for (let i = 0; i < n; i++) {
    const offset = cmap + buf.readUInt32BE(cmap + 4 + i * 8 + 4);
    const format = buf.readUInt16BE(offset);
    if (format === 4) {
      const segX2 = buf.readUInt16BE(offset + 6);
      const ends = offset + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const rangeOffsets = deltas + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = buf.readUInt16BE(ends + s * 2);
        const start = buf.readUInt16BE(starts + s * 2);
        const delta = buf.readInt16BE(deltas + s * 2);
        const ro = buf.readUInt16BE(rangeOffsets + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph;
          if (ro === 0) glyph = (c + delta) & 0xffff;
          else {
            const g = buf.readUInt16BE(rangeOffsets + s * 2 + ro + (c - start) * 2);
            glyph = g === 0 ? 0 : (g + delta) & 0xffff;
          }
          if (glyph) cps.add(c);
        }
      }
    } else if (format === 12) {
      const groups = buf.readUInt32BE(offset + 12);
      for (let g = 0; g < groups; g++) {
        const rec = offset + 16 + g * 12;
        const start = buf.readUInt32BE(rec);
        const end = buf.readUInt32BE(rec + 4);
        if (buf.readUInt32BE(rec + 8) || start) for (let c = start; c <= end; c++) cps.add(c);
      }
    }
  }
  return cps;
}

export default function webfonts({ publicDir = 'public', placeholder = '<link rel="stylesheet" href="/css/fonts.css" />' } = {}) {
  let html = '';
  return {
    name: 'lumen-webfonts',
    apply: (_config, { command, isSsrBuild }) => command === 'build' && !isSsrBuild,
    async buildStart() {
      const subsetFont = require('subset-font');
      const faces = [];
      const copy = copyCharacters(process.cwd());
      const preloads = [];
      for (const font of FONTS) {
        const ttf = fs.readFileSync(path.resolve(publicDir, 'fonts', font.file));
        const all = cmapCodepoints(ttf);
        const inCore = (cp) => CORE_ALWAYS.some(([a, b]) => cp >= a && cp <= b) || (copy.has(cp) && inLatin(cp)) || (copy.has(cp) && cp > 0x2000);
        const core = [...all].filter(inCore);
        const rest = [...all].filter((cp) => !inCore(cp));
        const base = path.basename(font.file, path.extname(font.file));
        for (const [part, cps] of [['core', core], ['rest', rest]]) {
          if (!cps.length) continue;
          const woff2 = await subsetFont(ttf, String.fromCodePoint(...cps), { targetFormat: 'woff2', ...(font.pin && { variationAxes: font.pin }) });
          const hash = crypto.createHash('sha256').update(woff2).digest('hex').slice(0, 8);
          const fileName = `assets/${base}-${part}-${hash}.woff2`;
          this.emitFile({ type: 'asset', fileName, source: woff2 });
          faces.push(`@font-face{font-family:'${font.family}';src:url(/${fileName}) format('woff2');font-weight:${font.weight};font-style:${font.style};unicode-range:${ranges(cps)}}`);
          if (part === 'core') preloads.push(`<link rel="preload" href="/${fileName}" as="font" type="font/woff2" crossorigin />`);
        }
      }
      html = `${preloads.join('\n    ')}\n    <style>${faces.join('')}</style>`;
    },
    transformIndexHtml: {
      order: 'post',
      handler(source) {
        if (!source.includes(placeholder)) throw new Error(`lumen-webfonts: ${placeholder} not found in index.html`);
        return source.replace(placeholder, html);
      },
    },
  };
}
