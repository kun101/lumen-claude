// Writes Brotli (.br) and gzip (.gz) copies of the compressible files in dist/, so the server can
// send compressed responses without compressing them on every request. Run by `npm run build`.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const DIST = path.resolve('dist');
const COMPRESSIBLE = /\.(html|js|mjs|css|json|svg|txt|ttf|otf|webmanifest)$/i;

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (COMPRESSIBLE.test(entry.name)) yield full;
  }
}

let before = 0;
let after = 0;
for (const file of walk(DIST)) {
  const body = fs.readFileSync(file);
  if (body.length <= 1024) continue;
  const font = /\.(ttf|otf)$/i.test(file);
  const br = zlib.brotliCompressSync(body, {
    params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: body.length,
      [zlib.constants.BROTLI_PARAM_MODE]: font ? zlib.constants.BROTLI_MODE_FONT : zlib.constants.BROTLI_MODE_TEXT,
    },
  });
  fs.writeFileSync(`${file}.br`, br);
  fs.writeFileSync(`${file}.gz`, zlib.gzipSync(body, { level: 9 }));
  before += body.length;
  after += br.length;
}
console.log(`compress-dist: ${(before / 1024).toFixed(0)} kB -> ${(after / 1024).toFixed(0)} kB (Brotli)`);
