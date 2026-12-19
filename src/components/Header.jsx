import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { sumBy } from '../lib/collections.js';
import { useApp } from '../context/AppContext.jsx';
import { SIZES, imgAttrs } from '../lib/image.js';

export default function Header() {
  const { cart, scrollY } = useApp();
  const count = sumBy(cart, 'quantity');
  return (
    <header className={`site-header ${scrollY > 40 ? 'is-scrolled' : ''}`}>
      <div className="container d-flex align-items-center justify-content-between">
        <Link to="/" className="brand" aria-label="Lumen Prints home">
          <img {...imgAttrs('/images/logo.png', SIZES.logo)} alt="" className="brand-logo" />
          <span>Lumen Prints</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          <NavLink to="/" end>Home</NavLink>
          <NavLink to="/shop">Shop</NavLink>
          <NavLink to="/cart" className="cart-link" data-testid="cart-link">
            <i className="fa-solid fa-bag-shopping" aria-hidden="true" /> Cart
            <span className="badge rounded-pill cart-count" data-testid="cart-count">{count}</span>
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
