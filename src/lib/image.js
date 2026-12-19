import IMAGES from './images.json';

// Displayed widths (CSS px) of each kind of image, for the browser to pick a derived version that is
// sharp at the screen's pixel density. See scripts/derive-images.mjs.
export const SIZES = {
  card: '(min-width: 1400px) 330px, (min-width: 992px) 25vw, (min-width: 768px) 33vw, 50vw',
  carousel: '(min-width: 1400px) 636px, (min-width: 768px) 50vw, 100vw',
  // The product page's main image sits in a padded box: 104 px narrower than the screen on phones, and
  // a fixed width at each of Bootstrap's container breakpoints above that.
  main: '(min-width: 1400px) 656px, (min-width: 1200px) 551px, (min-width: 992px) 446px, (min-width: 768px) 616px, (min-width: 576px) 436px, calc(100vw - 104px)',
  tile: '(min-width: 1400px) 416px, (min-width: 768px) 33vw, 100vw',
  room: '(min-width: 1400px) 290px, 22vw',
  thumb: '96px',
  avatar: '56px',
  logo: '36px',
};

// Attributes for an <img> of a master image (`/images/...png`): smaller WebP versions in `srcSet`,
// plus the intrinsic size so the browser reserves the right space before the image arrives.
export function imgAttrs(src, sizes) {
  const entry = IMAGES[src];
  if (!entry) return { src };
  const versions = entry.webp;
  return {
    src: versions[versions.length - 1][1],
    srcSet: versions.map(([w, url]) => `${url} ${w}w`).join(', '),
    sizes,
    width: entry.width,
    height: entry.height,
  };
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
