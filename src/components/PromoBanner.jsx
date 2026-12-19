import React, { useEffect, useState } from 'react';
import { useCatalogue } from '../context/AppContext.jsx';

const DISMISSED_KEY = 'lumen-promo-dismissed';

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

// Shown from the first paint, so it never pushes the page down after it has appeared. It's part of
// the server-rendered HTML; for visitors who dismissed it, an inline script in index.html hides it
// (the `promo-dismissed` class) before the page is shown, and it's removed once the app has loaded.
export default function PromoBanner() {
  const { config } = useCatalogue();
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (wasDismissed()) setVisible(false);
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISSED_KEY, '1');
    setVisible(false);
  };

  return (
    <div className="promo-banner" data-testid="promo-banner" role="region" aria-label="Promotion">
      <div className="container d-flex align-items-center justify-content-center gap-2">
        <i className="fa-solid fa-truck-fast" aria-hidden="true" />
        <span>
          {config.promo.text} <strong>{config.promo.code}</strong>
        </span>
        <button type="button" className="promo-dismiss" aria-label="Dismiss promotion" data-testid="promo-dismiss" onClick={dismiss}>
          <i className="fa-solid fa-xmark" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
