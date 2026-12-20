// The product page's data. On a first visit straight to /product/:slug, the request is started
// together with the store's startup requests (see AppContext) so the page can render as soon as the
// app does, instead of showing a spinner and fetching afterwards.
const pending = new Map();

function request(slug) {
  return fetch(`/api/products/${slug}`).then((r) => (r.ok ? r.json() : null));
}

// Starts loading the product for the current URL, if it is a product page.
export function preloadCurrentProduct() {
  const match = window.location.pathname.match(/^\/product\/([^/]+)\/?$/);
  if (!match) return null;
  const slug = decodeURIComponent(match[1]);
  const entry = { promise: request(slug), value: undefined };
  entry.promise.then((value) => { entry.value = value; }, () => {});
  pending.set(slug, entry);
  return entry.promise;
}

// A result the server already provided (inlined into the page).
export function seedProduct(slug, value) {
  pending.set(slug, { promise: Promise.resolve(value), value });
}

// A preloaded result, if one has arrived for this slug. Reading it doesn't use it up: React may render
// the page more than once before showing it (e.g. when it restarts an interrupted hydration), and
// every attempt must see the same data or the server-rendered page is thrown away. The page calls
// forgetLoadedProduct once it is shown, so later visits fetch fresh data.
export function peekLoadedProduct(slug) {
  const entry = pending.get(slug);
  return entry ? entry.value : undefined;
}

export function forgetLoadedProduct(slug) {
  pending.delete(slug);
}

export function loadProduct(slug) {
  const entry = pending.get(slug);
  if (entry) {
    pending.delete(slug);
    return entry.promise;
  }
  return request(slug);
}
