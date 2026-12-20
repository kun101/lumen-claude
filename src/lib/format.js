import { formatLong, fromNow } from './dates.js';
import { orderBy } from './collections.js';

// Exactly what `new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)`
// returns ("$1,234.50", "-$5.00"), without Intl: the first Intl formatter a page creates loads the
// browser's locale data, ~40 ms of a phone's main thread while the page starts. Like Intl, it rounds
// the number's shortest decimal form (what String(number) shows) to cents, halves away from zero.
// Values that can't be written that way (non-finite, or 1e21 and above) still go through Intl.
let intlPrice;
export function formatPrice(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || Math.abs(number) >= 1e21) {
    intlPrice ??= new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    return intlPrice.format(value);
  }
  const sign = number < 0 || Object.is(number, -0) ? '-' : '';
  const decimal = String(Math.abs(number));
  let cents; // the amount in cents, as a string of digits
  if (decimal.includes('e')) {
    cents = '0'; // below 1e-6 (the only magnitudes String writes with an exponent here)
  } else {
    const [whole, fraction = ''] = decimal.split('.');
    cents = (BigInt(whole + fraction.slice(0, 2).padEnd(2, '0')) + (fraction[2] >= '5' ? 1n : 0n)).toString();
  }
  cents = cents.padStart(3, '0');
  const dollars = cents.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ',');
  return `${sign}$${dollars}.${cents.slice(-2)}`;
}

export function timeAgo(date) {
  return fromNow(date);
}

export function longDate(date) {
  return formatLong(date);
}

export const SIZE_LABELS = {
  A4: '21 × 29.7 cm',
  A3: '29.7 × 42 cm',
  A2: '42 × 59.4 cm',
};

export const CATEGORY_LABELS = {
  abstract: 'Abstract',
  geometric: 'Geometric',
  landscape: 'Landscape',
};

// The six most recently added prints get a "New" badge (computed once per catalogue).
const newArrivals = new WeakMap();

export function isNewArrival(product, products) {
  if (!newArrivals.has(products)) {
    newArrivals.set(products, new Set(orderBy(products, ['createdAt', 'id'], ['desc', 'asc']).slice(0, 6).map((p) => p.id)));
  }
  return newArrivals.get(products).has(product.id);
}
