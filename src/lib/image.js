import IMAGES from './images.json';

// Displayed widths (CSS px) of each kind of image, in the syntax of the `sizes` attribute, from which
// imageSources picks the derived versions to show (see scripts/derive-images.mjs). Measured in the
// layouts at each of Bootstrap's breakpoints; where the same kind of image appears in several layouts
// (e.g. product cards in the shop's grid and in the home page's), the widest.
export const SIZES = {
  card: '(min-width: 1400px) 306px, (min-width: 1200px) 261px, (min-width: 992px) 216px, (min-width: 768px) 336px, (min-width: 576px) 246px, calc(50vw - 24px)',
  carousel: '(min-width: 1400px) 624px, (min-width: 1200px) 534px, (min-width: 992px) 444px, (min-width: 768px) 324px, (min-width: 576px) 516px, calc(100vw - 24px)',
  // The product page's main image sits in a padded box: 104 px narrower than the screen on phones, and
  // a fixed width at each of Bootstrap's container breakpoints above that.
  main: '(min-width: 1400px) 656px, (min-width: 1200px) 551px, (min-width: 992px) 446px, (min-width: 768px) 616px, (min-width: 576px) 436px, calc(100vw - 104px)',
  tile: '(min-width: 1400px) 416px, (min-width: 1200px) 356px, (min-width: 992px) 296px, (min-width: 768px) 216px, (min-width: 576px) 516px, calc(100vw - 24px)',
  room: '(min-width: 1400px) 224px, (min-width: 1200px) 190px, (min-width: 992px) 156px, (min-width: 768px) 111px, (min-width: 576px) 77px, calc(19vw - 24px)',
  thumb: '(min-width: 768px) 96px, 72px',
  avatar: '56px',
  logo: '36px',
};

// Parses a `sizes` value from SIZES into clauses { min, px, vw } (the image is `px + vw * viewport / 100`
// CSS px wide from a viewport `min` px wide up to the next clause's), widest viewports first.
function parseSizes(sizes) {
  return sizes.split(/,\s*(?![^(]*\))/).map((clause) => {
    const m = clause.trim().match(/^(?:\(min-width:\s*(\d+)px\)\s+)?(.+)$/);
    const value = m[2].trim();
    let px = 0;
    let vw = 0;
    const calc = value.match(/^calc\((\d+(?:\.\d+)?)vw\s*-\s*(\d+(?:\.\d+)?)px\)$/);
    if (calc) [vw, px] = [Number(calc[1]), -Number(calc[2])];
    else if (value.endsWith('vw')) vw = parseFloat(value);
    else px = parseFloat(value);
    return { min: m[1] ? Number(m[1]) : 0, px, vw };
  });
}

// The smallest derived version at least `width` pixels wide, or the largest.
function pick(versions, width) {
  return versions.find(([w]) => w >= width) || versions[versions.length - 1];
}

const sourceCache = new Map();

// The files to show a master image (`/images/...png`) at the CSS widths described by `sizes`: for each
// range of viewport widths, the smallest derived WebP version that is at least twice as wide as the
// image is displayed there, so it stays sharp on 2x (retina) screens. Returns { sources, img }:
// `sources` are { media, srcSet } for <source> elements (widest viewports first) and `img` the
// attributes of the <img>: the version for the narrowest viewports and the intrinsic size, so the
// browser reserves the right space before the image arrives.
//
// One file per viewport range (rather than `srcset` with `w` descriptors and `sizes`) keeps each
// image's natural size the size of its file, which is what the browser reports to scripts.
//
// With `avif`, an image that has AVIF copies (product prints, see scripts/derive-images.mjs) gets an
// AVIF <source> (`type: 'image/avif'`) of the same width ahead of each range's WebP: browsers that
// support AVIF show it, the others skip it and show the WebP as before. The last AVIF source has no
// media query and covers the <img>'s (narrowest) range.
export function imageSources(src, sizes, avif = false) {
  const key = `${src}\n${sizes}\n${avif}`;
  if (sourceCache.has(key)) return sourceCache.get(key);
  const entry = IMAGES[src];
  let result;
  if (!entry) {
    result = { sources: [], img: { src } };
  } else {
    const versions = entry.webp;
    // [viewport width from which a version applies, version], narrowest viewports first.
    const steps = [];
    const clauses = parseSizes(sizes);
    for (let i = clauses.length - 1; i >= 0; i--) {
      const { min, px, vw } = clauses[i];
      const max = i > 0 ? clauses[i - 1].min : Infinity;
      let from = min;
      while (from < max) {
        const version = pick(versions, 2 * (px + (vw * from) / 100));
        steps.push([from, version]);
        if (!vw || version === versions[versions.length - 1]) break;
        // This version is wide enough up to the viewport where the image reaches half its width.
        const next = Math.floor(((version[0] / 2 - px) * 100) / vw) + 1;
        if (next <= from) break;
        from = next;
      }
    }
    const merged = steps.filter((step, i) => i === 0 || step[1] !== steps[i - 1][1]);
    result = {
      sources: merged
        .slice(1)
        .reverse()
        .map(([from, [, url]]) => ({ media: `(min-width: ${from}px)`, srcSet: url })),
      img: { src: merged[0][1][1], width: entry.width, height: entry.height },
    };
    const avifOf = avif && entry.avif && new Map(entry.avif);
    if (avifOf && merged.every(([, [w]]) => avifOf.has(w))) {
      const typed = (media, w) => ({ media, srcSet: avifOf.get(w), type: 'image/avif' });
      result.sources = result.sources
        .flatMap((source, i) => [typed(source.media, merged[merged.length - 1 - i][1][0]), source])
        .concat(typed(undefined, merged[0][1][0]));
    }
  }
  sourceCache.set(key, result);
  return result;
}

// The largest derived version of a master image (for CSS backgrounds), or the master itself.
export function largest(src) {
  const entry = IMAGES[src];
  return entry ? entry.webp[entry.webp.length - 1][1] : src;
}

// A named variant of a master image (see `variants` in scripts/derive-images.mjs), or the largest
// version if there is none.
export function variant(src, name) {
  const entry = IMAGES[src];
  return (entry && entry.variants && entry.variants[name]) || largest(src);
}

// The smallest derived version at least `width` pixels wide.
export function atLeast(src, width) {
  const entry = IMAGES[src];
  if (!entry) return src;
  return (entry.webp.find(([w]) => w >= width) || entry.webp[entry.webp.length - 1])[1];
}
