import React, { useDeferredValue, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useCatalogue } from '../context/AppContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { CATEGORY_LABELS } from '../lib/format.js';
import { PRICE_RANGES, SORT_OPTIONS, matchesQuery, sortProducts, suggestTerm } from '../lib/search.js';
import { useReveal } from '../lib/useReveal.js';

// The search field. What the visitor types is kept in the field's own state, so a keystroke re-renders
// only the field and shows in the next frame. The search in the URL (`?q=`), and with it the results,
// follows right after as a deferred update. Before, each keystroke first updated the URL
// (history.replaceState) and React then put the field's previous text back until the results had
// rendered (which forced a layout), all before the browser could show the keystroke.
function SearchInput({ query, onSearch }) {
  const [value, setValue] = useState(query);
  // The searches this field has put in the URL that haven't reached `query` yet, and the last search
  // the field has sent or found there.
  const pending = useRef([]);
  const last = useRef(query);
  // The URL's search changed. Either one of this field's own searches arrived, or it came from
  // elsewhere ("Did you mean", back/forward), and the field then shows it.
  const [shownQuery, setShownQuery] = useState(query);
  if (query !== shownQuery) {
    setShownQuery(query);
    if (!pending.current.includes(query)) setValue(query);
  }
  useEffect(() => {
    const own = pending.current.indexOf(query);
    if (own >= 0) {
      pending.current = pending.current.slice(own + 1);
    } else {
      pending.current = [];
      last.current = query;
    }
  }, [query]);
  const deferredValue = useDeferredValue(value);
  useEffect(() => {
    if (deferredValue === last.current) return;
    last.current = deferredValue;
    pending.current.push(deferredValue);
    onSearch(deferredValue);
  }, [deferredValue]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <input
      id="search"
      type="search"
      className="form-control"
      placeholder="Prints, artists, moods…"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      data-testid="search-input"
    />
  );
}

export default function Shop() {
  const { products } = useCatalogue();
  const [params, setParams] = useSearchParams();
  useReveal();

  const query = params.get('q') || '';
  const categories = (params.get('cat') || '').split(',').filter((c) => CATEGORY_LABELS[c]);
  const price = PRICE_RANGES[params.get('price')] ? params.get('price') : 'any';
  const sort = SORT_OPTIONS[params.get('sort')] ? params.get('sort') : 'featured';

  useEffect(() => {
    document.title = 'Shop all prints — Lumen Prints';
  }, []);

  const update = (changes) => {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => {
      if (!value || value === 'any' || value === 'featured') next.delete(key);
      else next.set(key, value);
    });
    setParams(next, { replace: true });
  };

  const toggleCategory = (key) => {
    const next = categories.includes(key) ? categories.filter((c) => c !== key) : [...categories, key];
    update({ cat: next.join(',') });
  };

  // Filtering and sorting return new arrays; the shared catalogue is never mutated.
  const all = products;
  const results = sortProducts(
    all.filter((p) => matchesQuery(p, query) && (!categories.length || categories.includes(p.category)) && PRICE_RANGES[price].test(p)),
    sort,
  );
  // "Did you mean …?" (which compares the search with every word in the catalogue) is only shown
  // when nothing matches.
  const suggestion = results.length === 0 ? suggestTerm(query, all) : null;

  return (
    <div className="container shop">
      <div className="shop-header">
        <h1>Shop all prints</h1>
        <p className="text-muted">Archival giclée prints in A4, A3 and A2.</p>
      </div>
      <div className="row g-5">
        <aside className="col-lg-3">
          <div className="filters">
            <label htmlFor="search" className="filter-heading">Search</label>
            <div className="search-box">
              <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
              <SearchInput query={query} onSearch={(q) => update({ q })} />
            </div>

            <fieldset>
              <legend className="filter-heading">Style</legend>
              {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                <div className="form-check" key={key}>
                  <input
                    className="form-check-input"
                    type="checkbox"
                    id={`cat-${key}`}
                    checked={categories.includes(key)}
                    onChange={() => toggleCategory(key)}
                    data-testid={`category-${key}`}
                  />
                  <label className="form-check-label" htmlFor={`cat-${key}`}>{label}</label>
                </div>
              ))}
            </fieldset>

            <fieldset>
              <legend className="filter-heading">Price (A4)</legend>
              {Object.entries(PRICE_RANGES).map(([key, range]) => (
                <div className="form-check" key={key}>
                  <input
                    className="form-check-input"
                    type="radio"
                    name="price"
                    id={`price-${key}`}
                    checked={price === key}
                    onChange={() => update({ price: key })}
                    data-testid={`price-${key}`}
                  />
                  <label className="form-check-label" htmlFor={`price-${key}`}>{range.label}</label>
                </div>
              ))}
            </fieldset>
          </div>
        </aside>

        <section className="col-lg-9">
          <div className="results-bar">
            <p data-testid="results-count" aria-live="polite">
              {results.length} {results.length === 1 ? 'print' : 'prints'}
            </p>
            <label className="sort-label">
              Sort by
              <select className="form-select" value={sort} onChange={(e) => update({ sort: e.target.value })} data-testid="sort-select">
                {Object.entries(SORT_OPTIONS).map(([key, label]) => (
                  <option key={key} value={key}>{label}</option>
                ))}
              </select>
            </label>
          </div>

          {results.length === 0 ? (
            <div className="empty-results" data-testid="no-results">
              <p>No prints match “{query}”.</p>
              {suggestion && (
                <p>
                  Did you mean{' '}
                  <button type="button" className="btn btn-link p-0 align-baseline" onClick={() => update({ q: suggestion })} data-testid="search-suggestion">
                    {suggestion}
                  </button>
                  ?
                </p>
              )}
            </div>
          ) : (
            <div className="row g-4" data-testid="product-grid">
              {results.map((p, i) => (
                <div className="col-6 col-md-4" key={p.id}>
                  <ProductCard product={p} lazy={i >= 6} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
