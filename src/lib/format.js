import { formatLong, fromNow } from './dates.js';
import { orderBy } from './collections.js';

export function formatPrice(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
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
