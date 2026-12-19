// Derives smaller WebP versions of the master images in public/images/ (which stay untouched).
//
//   node scripts/derive-images.mjs
//
// Writes public/assets/img/<name>-<width>.<hash>.webp and src/lib/images.json, which maps each master
// path to its size and derived versions. The output is committed, so the build needs no image tools.
// File names contain a content hash, so the server can let browsers cache them for good (/assets/).
// Run it again after adding or changing a master image.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';

const PUBLIC = path.resolve('public');
const OUT = path.join(PUBLIC, 'assets', 'img');
const MANIFEST = path.resolve('src/lib/images.json');

// Widths are chosen so every image is at least 2x its largest displayed CSS size for the layouts
// that request that version (see the `sizes` attributes in src/lib/image.js).
const RULES = [
  { match: /^images\/products\//, widths: [400, 800, 1200] },
  { match: /^images\/avatars\//, widths: [112, 168] },
  { match: /^images\/logo\.png$/, widths: [72, 108], png: [64] }, // png: the favicon (index.html)
  { match: /^images\/hero\.png$/, widths: [] }, // shown with background-size: cover, needs full size on phones too
  { match: /^images\/room\.png$/, widths: [1200, 2000] },
];
const QUALITY = 82;

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(png|jpe?g)$/i.test(entry.name)) yield full;
  }
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const manifest = {};
let before = 0;
let after = 0;

for (const file of walk(path.join(PUBLIC, 'images'))) {
  const rel = path.relative(PUBLIC, file).split(path.sep).join('/');
  const rule = RULES.find((r) => r.match.test(rel));
  if (!rule) continue;
  const { width, height } = await sharp(file).metadata();
  const base = path.basename(rel, path.extname(rel));
  const prefix = rel.startsWith('images/products/') ? '' : rel.startsWith('images/avatars/') ? 'avatar-' : '';
  const versions = [];
  for (const w of rule.widths.filter((x) => x < width).concat(width).filter((x, i, a) => a.indexOf(x) === i)) {
    const buf = await sharp(file)
      .resize({ width: w, kernel: 'lanczos3' })
      .webp({ quality: QUALITY, effort: 6, smartSubsample: true })
      .toBuffer();
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const name = `${prefix}${base}-${w}.${hash}.webp`;
    fs.writeFileSync(path.join(OUT, name), buf);
    versions.push([w, `/assets/img/${name}`]);
    after += buf.length;
  }
  const pngs = [];
  for (const w of rule.png || []) {
    const buf = await sharp(file).resize({ width: w, kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toBuffer();
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const name = `${prefix}${base}-${w}.${hash}.png`;
    fs.writeFileSync(path.join(OUT, name), buf);
    pngs.push([w, `/assets/img/${name}`]);
    after += buf.length;
  }
  before += fs.statSync(file).size;
  manifest[`/${rel}`] = { width, height, webp: versions, ...(pngs.length && { png: pngs }) };
}

fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
console.log(`derive-images: ${Object.keys(manifest).length} images, ${(before / 1e6).toFixed(1)} MB of masters -> ${(after / 1e6).toFixed(1)} MB of WebP`);
