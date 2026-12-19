import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { track } from '../lib/analytics.js';
import { preloadCurrentProduct } from '../lib/productRequest.js';

const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

// The featured carousel's position has a context of its own, so changing slides (every 5 seconds, or
// on a click) only re-renders the carousel instead of everything that uses the store's context.
const SlideContext = createContext(null);
export const useSlide = () => useContext(SlideContext);

function SlideProvider({ children }) {
  const [slide, setSlide] = useState(0);

  // Featured carousel autoplay.
  useEffect(() => {
    const id = setInterval(() => setSlide((s) => s + 1), 5000);
    return () => clearInterval(id);
  }, []);

  const value = useMemo(() => ({ slide, setSlide }), [slide]);
  return <SlideContext.Provider value={value}>{children}</SlideContext.Provider>;
}

const CART_KEY = 'lumen-cart';

function readCart() {
  try {
    return JSON.parse(localStorage.getItem(CART_KEY) || '[]');
  } catch {
    return [];
  }
}

// `initialData` ({ config, products, testimonials }) is provided when the server inlined it into the
// page; `ssrProduct` only while rendering a product page on the server.
export function AppProvider({ children, initialData, ssrProduct = null }) {
  const [config, setConfig] = useState(initialData ? initialData.config : null);
  const [products, setProducts] = useState(initialData ? initialData.products : []);
  const [testimonials, setTestimonials] = useState(initialData ? initialData.testimonials : []);
  const [loading, setLoading] = useState(!initialData);
  // The server can't see the visitor's cart: it renders an empty one (and an inline script puts the
  // real count into the header before the page is shown).
  const [cart, setCart] = useState(() => (typeof window === 'undefined' ? [] : readCart()));
  const [toast, setToast] = useState(null);

  // Load everything the store needs up front so pages never show partial data. The requests run in
  // parallel; the catalogue views don't need each product's reviews, so they're left out (summary=1).
  useEffect(() => {
    if (initialData) return;
    async function load() {
      const product = preloadCurrentProduct();
      const [cfg, catalogue, t] = await Promise.all(
        ['/api/config', '/api/products?summary=1', '/api/testimonials'].map((url) => fetch(url).then((r) => r.json())),
      );
      // On a product page, wait for the product too (it arrives about as fast) so the page renders in one go.
      if (product) await product.catch(() => {});
      setConfig(cfg);
      setProducts(catalogue.products);
      setTestimonials(t.testimonials);
      setLoading(false);
    }
    load();
  }, []);

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart]);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  const addToCart = (product, size, quantity) => {
    setCart((current) => {
      const next = current.map((l) => ({ ...l }));
      const line = next.find((l) => l.productId === product.id && l.size === size);
      if (line) line.quantity = Math.min(10, line.quantity + quantity);
      else next.push({ productId: product.id, slug: product.slug, title: product.title, image: product.image, size, price: product.prices[size], quantity });
      return next;
    });
    track('add_to_cart', { productId: product.id, size, quantity });
    showToast(`Added “${product.title}” (${size}) to your cart`);
  };

  const updateQuantity = (productId, size, quantity) => {
    setCart((current) => current.map((l) => (l.productId === productId && l.size === size ? { ...l, quantity: Math.max(1, Math.min(10, quantity)) } : l)));
  };

  const removeLine = (productId, size) => {
    setCart((current) => current.filter((l) => !(l.productId === productId && l.size === size)));
  };

  const clearCart = () => setCart([]);

  const value = {
    config, products, testimonials, loading,
    cart, addToCart, updateQuantity, removeLine, clearCart,
    toast, showToast, ssrProduct,
  };
  return (
    <AppContext.Provider value={value}>
      <SlideProvider>{children}</SlideProvider>
    </AppContext.Provider>
  );
}
