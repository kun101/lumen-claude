// Small replacements for the few lodash helpers the storefront used, with the same results for the
// values we pass them (strings, numbers and booleans).

function compareValues(a, b) {
  if (a === b) return 0;
  return a > b ? 1 : a < b ? -1 : 0;
}

// Like lodash `orderBy`: a stable sort by several keys (property names or functions), each 'asc' or
// 'desc'. Returns a new array.
export function orderBy(list, iteratees, orders = []) {
  const getters = iteratees.map((it) => (typeof it === 'function' ? it : (item) => item[it]));
  return list
    .map((item, index) => ({ item, index, keys: getters.map((get) => get(item)) }))
    .sort((a, b) => {
      for (let i = 0; i < getters.length; i++) {
        const result = compareValues(a.keys[i], b.keys[i]);
        if (result) return orders[i] === 'desc' ? -result : result;
      }
      return a.index - b.index;
    })
    .map(({ item }) => item);
}

export function sumBy(list, iteratee) {
  const get = typeof iteratee === 'function' ? iteratee : (item) => item[iteratee];
  let total = 0;
  for (const item of list) total += get(item);
  return total;
}

export function groupBy(list, key) {
  const groups = {};
  for (const item of list) (groups[item[key]] ||= []).push(item);
  return groups;
}
