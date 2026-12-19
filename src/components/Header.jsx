import React, { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { sumBy } from '../lib/collections.js';
import { useCart } from '../context/AppContext.jsx';
import { SIZES } from '../lib/image.js';
import Picture from './Picture.jsx';

export default function Header() {
  const { cart } = useCart();
  const count = sumBy(cart, 'quantity');

  // Header style depends on scroll position. Only crossing the threshold re-renders the header.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header className={`site-header ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="container d-flex align-items-center justify-content-between">
        <Link to="/" className="brand" aria-label="Lumen Prints home">
          <Picture src="/images/logo.png" sizes={SIZES.logo} alt="" className="brand-logo" />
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
