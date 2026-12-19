import moment from 'moment';
import _ from 'lodash';

export function formatPrice(value) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);
}

export function timeAgo(date) {
  return moment(date).fromNow();
}

export function longDate(date) {
  return moment(date).format('LL');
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

// The six most recently added prints get a "New" badge.
export function isNewArrival(product, products) {
  return _.orderBy(products, ['createdAt', 'id'], ['desc', 'asc']).slice(0, 6).some((p) => p.id === product.id);
}
