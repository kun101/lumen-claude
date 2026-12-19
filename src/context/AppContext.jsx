import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { track } from '../lib/analytics.js';
import { preloadCurrentProduct } from '../lib/productRequest.js';

// The store's state is split by how often it changes, so an update only re-renders what uses it:
//  - catalogue: config, products, testimonials (set once);
//  - cart: the cart lines (changes on add/update/remove), and its actions (never change);
//  - toast: the confirmation message.
const CatalogueContext = createContext(null);
const CartContext = createContext(null);
const CartActionsContext = createContext(null);
const ToastContext = createContext(null);

export const useCatalogue = () => useContext(CatalogueContext);
export const useCart = () => ({ ...useContext(CartActionsContext), ...useContext(CartContext) });
export const useCartActions = () => useContext(CartActionsContext);
export const useToast = () => useContext(ToastContext);

// Everything at once (re-renders on any change; prefer the hooks above).
export const useApp = () => ({ ...useCatalogue(), ...useCart(), ...useToast() });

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

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const addToCart = useCallback((product, size, quantity) => {
    setCart((current) => {
      const next = current.map((l) => ({ ...l }));
      const line = next.find((l) => l.productId === product.id && l.size === size);
      if (line) line.quantity = Math.min(10, line.quantity + quantity);
      else next.push({ productId: product.id, slug: product.slug, title: product.title, image: product.image, size, price: product.prices[size], quantity });
      return next;
    });
    track('add_to_cart', { productId: product.id, size, quantity });
    showToast(`Added “${product.title}” (${size}) to your cart`);
  }, [showToast]);

  const updateQuantity = useCallback((productId, size, quantity) => {
    setCart((current) => current.map((l) => (l.productId === productId && l.size === size ? { ...l, quantity: Math.max(1, Math.min(10, quantity)) } : l)));
  }, []);

  const removeLine = useCallback((productId, size) => {
    setCart((current) => current.filter((l) => !(l.productId === productId && l.size === size)));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const catalogue = useMemo(
    () => ({ config, products, testimonials, loading, ssrProduct }),
    [config, products, testimonials, loading, ssrProduct],
  );
  const cartValue = useMemo(() => ({ cart }), [cart]);
  const cartActions = useMemo(() => ({ addToCart, updateQuantity, removeLine, clearCart }), [addToCart, updateQuantity, removeLine, clearCart]);
  const toastValue = useMemo(() => ({ toast, showToast }), [toast, showToast]);

  return (
    <CatalogueContext.Provider value={catalogue}>
      <CartActionsContext.Provider value={cartActions}>
        <CartContext.Provider value={cartValue}>
          <ToastContext.Provider value={toastValue}>
            <SlideProvider>{children}</SlideProvider>
          </ToastContext.Provider>
        </CartContext.Provider>
      </CartActionsContext.Provider>
    </CatalogueContext.Provider>
  );
}
