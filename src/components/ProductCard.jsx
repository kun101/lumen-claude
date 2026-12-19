import React, { memo } from 'react';
import { Link } from 'react-router-dom';
import { useCatalogue } from '../context/AppContext.jsx';
import { formatPrice, isNewArrival } from '../lib/format.js';
import Stars from './Stars.jsx';
import { SIZES } from '../lib/image.js';
import Picture from './Picture.jsx';

// Memoized: cards only re-render when their product (or the catalogue) changes.
export default memo(function ProductCard({ product, lazy = true }) {
  const { products } = useCatalogue();
  const isNew = isNewArrival(product, products);
  return (
    <article className="product-card reveal" data-testid="product-card" data-slug={product.slug}>
      <Link to={`/product/${product.slug}`} className="product-card-link">
        <div className="product-card-media">
          <Picture src={product.image} sizes={SIZES.card} loading={lazy ? 'lazy' : undefined} alt={product.title} data-testid="product-image" />
          {isNew && <span className="badge-new">New</span>}
        </div>
        <div className="product-card-body">
          <h3 className="product-card-title">{product.title}</h3>
          <p className="product-card-artist">{product.artist}</p>
          <div className="product-card-meta">
            <Stars rating={product.rating} />
            <span className="review-count">({product.reviewCount})</span>
          </div>
          <p className="product-card-price" data-testid="card-price">from {formatPrice(product.prices.A4)}</p>
        </div>
      </Link>
    </article>
  );
});
