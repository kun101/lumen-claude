import React, { memo, useDeferredValue, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { groupBy } from '../lib/collections.js';
import { useCartActions, useCatalogue } from '../context/AppContext.jsx';
import ProductCard from '../components/ProductCard.jsx';
import Stars from '../components/Stars.jsx';
import NotFound from './NotFound.jsx';
import { CATEGORY_LABELS, SIZE_LABELS, formatPrice, longDate, timeAgo } from '../lib/format.js';
import { formatMonthDay } from '../lib/dates.js';
import { revealInView, useReveal } from '../lib/useReveal.js';
import { forgetLoadedProduct, loadProduct, peekLoadedProduct } from '../lib/productRequest.js';
import { SIZES, atLeast } from '../lib/image.js';
import Picture from '../components/Picture.jsx';

// Whether any part of an element is within the window.
function inView(el) {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
}

// Memoized (like ReviewItem): choosing a size or quantity doesn't re-render the chart or the reviews.
const PriceHistory = memo(function PriceHistory({ history }) {
  const canvas = useRef(null);
  useEffect(() => {
    // Chart.js is only needed here, so it's loaded on demand instead of with the rest of the store.
    // Building the chart is a long task on a phone (~120 ms at 4x CPU slowdown), so it is built only
    // when the chart comes within 300 px of the window (on phones it starts below the fold), not
    // while the page loads. The code is fetched right away, so the chart is ready by then.
    let chart;
    let cancelled = false;
    let observer;
    const chartModule = import('../lib/chart.js');
    const build = (Chart) => {
      chart = new Chart(canvas.current, {
        type: 'line',
        data: {
          labels: history.map((h) => formatMonthDay(h.date)),
          datasets: [{
            data: history.map((h) => h.price),
            borderColor: '#c2502b',
            backgroundColor: 'rgba(194, 80, 43, 0.08)',
            fill: true,
            tension: 0.3,
            pointRadius: 0,
            borderWidth: 2,
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { maxTicksLimit: 6, color: '#6f6a63' } },
            y: { ticks: { callback: (v) => `$${v}`, color: '#6f6a63' }, grid: { color: '#ece6dc' } },
          },
          // Chart.js's entry animation redraws the chart ~60 times in its first second. It only plays
          // if the chart is on screen; out of view (still approaching) the chart is drawn finished
          // right away, as visitors find it when they scroll to it.
          ...(!inView(canvas.current) && { animation: false }),
        },
      });
    };
    chartModule.then(({ default: Chart }) => {
      if (cancelled) return;
      observer = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        build(Chart);
      }, { rootMargin: '300px 0px' });
      observer.observe(canvas.current);
    });
    return () => {
      cancelled = true;
      observer?.disconnect();
      chart?.destroy();
    };
  }, [history]);
  return (
    <div className="price-chart" data-testid="price-chart">
      <canvas ref={canvas} aria-label="A4 price over the last six months" role="img" />
    </div>
  );
});

const ReviewItem = memo(function ReviewItem({ review }) {
  return (
    <li className="review reveal" data-testid="review-item">
      <div className="review-head">
        <Stars rating={review.rating} />
        <strong className="review-title">{review.title}</strong>
      </div>
      <p className="review-body">{review.body}</p>
      <p className="review-meta">
        {review.author}
        {review.verified && <span className="verified"><i className="fa-solid fa-circle-check" aria-hidden="true" /> Verified buyer</span>}
        <span>Size {review.size}</span>
        <time dateTime={review.createdAt} title={longDate(review.createdAt)}>{timeAgo(review.createdAt)}</time>
        <span className="helpful"><i className="fa-regular fa-thumbs-up" aria-hidden="true" /> {review.helpful}</span>
      </p>
    </li>
  );
});

// The review list keeps its own "Show all" state, so showing more reviews re-renders only the list,
// not the rest of the product page.
const ReviewList = memo(function ReviewList({ allReviews, reviewCount }) {
  const [showAll, setShowAll] = useState(false);
  // "Show all reviews" first renders the next few reviews (more than fit on screen), so the page
  // responds right away, then the rest of the list in the background a moment later.
  const showAllDeferred = useDeferredValue(showAll);
  const reviews = showAll ? (showAllDeferred ? allReviews : allReviews.slice(0, 10)) : allReviews.slice(0, 5);
  // Fade in the reviews that are now on screen (useReveal only runs when the whole page renders).
  useEffect(() => {
    if (showAll) revealInView();
  }, [showAll, showAllDeferred]);
  return (
    <>
      <ul className="review-list" data-testid="review-list">
        {reviews.map((r) => (
          <ReviewItem key={r.id} review={r} />
        ))}
      </ul>
      {!showAll && allReviews.length > 5 && (
        <button type="button" className="btn btn-outline-dark" onClick={() => setShowAll(true)} data-testid="show-all-reviews">
          Show all {reviewCount} reviews
        </button>
      )}
    </>
  );
});

// The price, the size choice, the quantity and "Add to cart" (the size and quantity are its own state,
// so choosing a size or quantity re-renders only this part of the product page). Keyed by product, so
// another print starts again at A4 and one.
function BuyBox({ product }) {
  const { addToCart } = useCartActions();
  const [size, setSize] = useState('A4');
  const [quantity, setQuantity] = useState(1);
  return (
    <>
      <p className="product-price" data-testid="product-price">{formatPrice(product.prices[size])}</p>

      <div className="size-options" role="group" aria-label="Size">
        {product.sizes.map((s) => (
          <button
            key={s}
            type="button"
            className={`size-option ${size === s ? 'selected' : ''}`}
            aria-pressed={size === s}
            onClick={() => setSize(s)}
            data-testid={`size-${s}`}
          >
            <strong>{s}</strong>
            <small>{SIZE_LABELS[s]}</small>
          </button>
        ))}
      </div>

      <div className="buy-row">
        <label className="visually-hidden" htmlFor="quantity">Quantity</label>
        <input
          id="quantity"
          type="number"
          min="1"
          max="10"
          className="form-control quantity-input"
          value={quantity}
          onChange={(e) => setQuantity(Math.max(1, Math.min(10, Number(e.target.value) || 1)))}
          data-testid="quantity-input"
        />
        <button type="button" className="btn btn-dark btn-lg flex-grow-1" onClick={() => addToCart(product, size, quantity)} data-testid="add-to-cart">
          <i className="fa-solid fa-bag-shopping" aria-hidden="true" /> Add to cart
        </button>
      </div>
    </>
  );
}

export default function Product() {
  const { slug } = useParams();
  const { ssrProduct } = useCatalogue();
  // The loaded product together with the slug it belongs to. When the URL moves to another print, the
  // page shows the spinner in the same render instead of first rendering the previous print again
  // under the new URL (whose elements would then be replaced a moment later).
  const [loaded, setLoaded] = useState(() => ({
    slug,
    product: ssrProduct && ssrProduct.slug === slug ? ssrProduct.product : peekLoadedProduct(slug),
  }));
  const product = loaded.slug === slug ? loaded.product : undefined;
  useReveal();

  useEffect(() => {
    // Already rendered with preloaded data for this slug (first visit): nothing to fetch.
    if (product !== undefined) {
      forgetLoadedProduct(slug);
      return undefined;
    }
    let active = true;
    loadProduct(slug).then((p) => {
      if (active) setLoaded({ slug, product: p });
    });
    return () => {
      active = false;
    };
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (product) document.title = `${product.title} by ${product.artist} — Lumen Prints`;
  }, [product]);

  if (product === undefined) {
    return (
      <div className="container page-spinner" role="status">
        <div className="spinner-border" aria-hidden="true" />
        <span className="visually-hidden">Loading print…</span>
      </div>
    );
  }
  if (product === null) return <NotFound />;

  const histogram = groupBy(product.reviews, 'rating');
  const soldPct = Math.round((product.edition.sold / product.edition.size) * 100);

  return (
    <div className="container product-page">
      <nav aria-label="Breadcrumb" className="crumbs">
        <Link to="/shop">Shop</Link> <span aria-hidden="true">/</span>{' '}
        <Link to={`/shop?cat=${product.category}`}>{CATEGORY_LABELS[product.category]}</Link> <span aria-hidden="true">/</span>{' '}
        <span>{product.title}</span>
      </nav>

      <div className="row g-5">
        <div className="col-lg-7">
          <div className="product-media">
            <Picture src={product.image} sizes={SIZES.main} avif fetchPriority="high" alt={product.title} className="product-main-image" data-testid="product-image" />
          </div>
        </div>
        <div className="col-lg-5">
          <div className="product-info">
            <h1 data-testid="product-title">{product.title}</h1>
            <p className="product-artist">by {product.artist}</p>
            <a href="#reviews" className="product-rating">
              <Stars rating={product.rating} /> <span>{product.rating.toFixed(1)} · {product.reviewCount} reviews</span>
            </a>
            <BuyBox key={product.id} product={product} />

            <div className="edition">
              <div className="d-flex justify-content-between">
                <span>Limited edition of {product.edition.size}</span>
                <span data-testid="edition-sold">{product.edition.sold} sold</span>
              </div>
              <div className="progress" role="progressbar" aria-valuenow={soldPct} aria-valuemin="0" aria-valuemax="100" aria-label="Edition sold">
                <div className="progress-bar" style={{ width: `${soldPct}%` }} />
              </div>
            </div>

            <ul className="product-perks">
              <li><i className="fa-solid fa-feather-pointed" aria-hidden="true" /> 310gsm cotton rag, pigment inks</li>
              <li><i className="fa-solid fa-truck-fast" aria-hidden="true" /> Ships in 3–5 days · free over $100</li>
              <li><i className="fa-solid fa-rotate-left" aria-hidden="true" /> 30-day returns</li>
            </ul>
          </div>
        </div>
      </div>

      <section className="product-section row g-5">
        <div className="col-lg-7">
          <h2>About this print</h2>
          {product.description.split('\n\n').map((para) => (
            <p key={para}>{para}</p>
          ))}
        </div>
        <div className="col-lg-5">
          <h2>Price history</h2>
          <PriceHistory history={product.priceHistory} />
        </div>
      </section>

      <section className="product-section">
        <h2>See it on a wall</h2>
        <div className="room-preview" data-testid="room-preview" style={{ '--room-sm': `url(${atLeast('/images/room.png', 1200)})`, '--room-lg': `url(${atLeast('/images/room.png', 2000)})` }}>
          <div className="room-frame">
            <Picture src={product.image} sizes={SIZES.room} loading="lazy" alt={`${product.title} framed on a living room wall`} />
          </div>
        </div>
      </section>

      <section className="product-section" id="reviews">
        <h2>Reviews</h2>
        <div className="row g-5">
          <div className="col-lg-4">
            <div className="review-summary">
              <p className="review-average" data-testid="rating-average">{product.rating.toFixed(1)}</p>
              <Stars rating={product.rating} />
              <p className="text-muted">{product.reviewCount} reviews</p>
              {[5, 4, 3, 2, 1].map((star) => {
                const count = (histogram[star] || []).length;
                return (
                  <div className="histogram-row" key={star}>
                    <span>{star}★</span>
                    <div className="progress"><div className="progress-bar" style={{ width: `${(count / product.reviewCount) * 100}%` }} /></div>
                    <span>{count}</span>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="col-lg-8">
            <ReviewList key={product.id} allReviews={product.reviews} reviewCount={product.reviewCount} />
          </div>
        </div>
      </section>

      <section className="product-section">
        <h2>You may also like</h2>
        <div className="row g-4" data-testid="related-products">
          {product.related.map((p) => (
            <div className="col-6 col-lg-3" key={p.id}>
              <ProductCard product={p} />
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
