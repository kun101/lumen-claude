// Derives smaller WebP (and a few AVIF) versions of the master images in public/images/ (which stay untouched).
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
  // Products also get AVIF copies of every width, for the product page's main image (the page's largest
  // element; see Picture's `avif` prop): see avifLike below.
  { match: /^images\/products\//, widths: [400, 640, 800, 1200], avif: true },
  { match: /^images\/avatars\//, widths: [112, 168] },
  { match: /^images\/logo\.png$/, widths: [72, 108], png: [64] }, // png: the favicon (index.html)
  // Shown with background-size: cover, so phones need the full size too. Below 768 px the hero sits
  // under an 82 % opaque overlay (src/styles/app.css), so only 18 % of the image shows through and a
  // more compressed copy ("overlay") looks the same there. Composited over the overlay at 2x on a phone
  // (2127x1152 px), quality 15 is within 50.4 dB PSNR of the master (max. difference 13/255, the
  // same as at quality 40: 51.2 dB). At 13.7 kB it fits in a new connection's first TCP window
  // (~14 kB), so the home page's largest element arrives one round trip sooner.
  // "overlayAvif" is the same copy as AVIF, for browsers that support it. It is 2127 px wide (the
  // displayed width at 2x on a 412x823 phone) at quality 10 and effort 9: 4.0 kB instead of 14 kB.
  // Composited the same way it is as close to the master as the old 6.5 kB AVIF (2400 px, quality 20)
  // at 2x on 412x823, 430x932 and 360x640 phones: 51.2/51.4/51.5 dB PSNR with a max. difference of
  // 14/12/12 (was 51.4/51.6/51.8 dB, 14/15/12). Under 4.3 kB, it arrives with the first window of
  // data on its connection even while five other requests share the network (Lighthouse's slow-4G
  // simulation gives each of six requests ~4.4 kB per round trip), one round trip sooner than 6.5 kB.
  { match: /^images\/hero\.png$/, widths: [], variants: { overlay: { width: 2400, quality: 15 }, overlayAvif: { width: 2127, quality: 10, effort: 9, format: 'avif' } } },
  { match: /^images\/room\.png$/, widths: [1200, 2000] },
];
const QUALITY = 82;

// Peak signal-to-noise ratio (dB) of an encoded image against the master resized to the same width.
async function psnr(file, width, buf) {
  const [a, b] = await Promise.all([
    sharp(file).resize({ width, kernel: 'lanczos3' }).removeAlpha().raw().toBuffer(),
    sharp(buf).removeAlpha().raw().toBuffer(),
  ]);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return 10 * Math.log10((255 * 255) / (sum / a.length));
}

// An AVIF copy that is at least as close to the master as the WebP copy `webp`: the lowest quality from
// 50 up (in steps of 5, full-resolution colour) whose PSNR is not below the WebP's. AVIF needs about
// half the bytes of WebP for that, e.g. 4.0 kB instead of 7.6 kB for a 640 px print, small enough to
// arrive in the first round trip of data on a busy phone connection.
async function avifLike(file, width, webp) {
  const target = await psnr(file, width, webp);
  let buf;
  for (let quality = 50; quality <= 90; quality += 5) {
    buf = await sharp(file).resize({ width, kernel: 'lanczos3' }).avif({ quality, effort: 9, chromaSubsampling: '4:4:4' }).toBuffer();
    if ((await psnr(file, width, buf)) >= target) break;
  }
  return buf;
}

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
  const avifVersions = [];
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
    if (rule.avif) {
      const avif = await avifLike(file, w, buf);
      const avifName = `${prefix}${base}-${w}.${crypto.createHash('sha1').update(avif).digest('hex').slice(0, 8)}.avif`;
      fs.writeFileSync(path.join(OUT, avifName), avif);
      avifVersions.push([w, `/assets/img/${avifName}`]);
      after += avif.length;
    }
  }
  const variants = {};
  for (const [variant, { width: w, quality, effort = 6, format = 'webp' }] of Object.entries(rule.variants || {})) {
    const resized = sharp(file).resize({ width: Math.min(w, width), kernel: 'lanczos3' });
    const buf = await (format === 'avif' ? resized.avif({ quality, effort }) : resized.webp({ quality, effort: 6, smartSubsample: true })).toBuffer();
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const name = `${prefix}${base}-${variant.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}-${Math.min(w, width)}.${hash}.${format}`;
    fs.writeFileSync(path.join(OUT, name), buf);
    variants[variant] = `/assets/img/${name}`;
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
  manifest[`/${rel}`] = { width, height, webp: versions, ...(avifVersions.length && { avif: avifVersions }), ...(pngs.length && { png: pngs }), ...(Object.keys(variants).length && { variants }) };
}

fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 1)}\n`);
console.log(`derive-images: ${Object.keys(manifest).length} images, ${(before / 1e6).toFixed(1)} MB of masters -> ${(after / 1e6).toFixed(1)} MB of WebP and AVIF`);
