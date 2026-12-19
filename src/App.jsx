import React, { Suspense, useEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { useCatalogue } from './context/AppContext.jsx';
import Header from './components/Header.jsx';
import PromoBanner from './components/PromoBanner.jsx';
import Footer from './components/Footer.jsx';
import Toast from './components/Toast.jsx';
import FullPageLoader from './components/FullPageLoader.jsx';
import Home from './pages/Home.jsx';
import Shop from './pages/Shop.jsx';
import Product from './pages/Product.jsx';
import Cart from './pages/Cart.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  const { loading } = useCatalogue();
  const { pathname } = useLocation();

  // Start each page at the top. A server-rendered page was already readable (and maybe scrolled)
  // before the app took over, so the first one is left where the visitor is.
  const firstRender = useRef(true);
  useEffect(() => {
    const first = firstRender.current;
    firstRender.current = false;
    if (first && document.getElementById('root').dataset.ssr) return;
    window.scrollTo(0, 0);
  }, [pathname]);

  if (loading) return <FullPageLoader />;

  return (
    <>
      <PromoBanner />
      <Header />
      <main id="main">
        {/* Suspense boundaries let React hydrate the page in several short tasks instead of one long one. */}
        <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/shop" element={<Shop />} />
          <Route path="/product/:slug" element={<Product />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </Suspense>
      </main>
      <Suspense fallback={null}>
        <Footer />
      </Suspense>
      <Toast />
    </>
  );
}
