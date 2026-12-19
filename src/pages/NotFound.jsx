import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';

export default function NotFound() {
  useEffect(() => {
    document.title = 'Page not found — Lumen Prints';
  }, []);
  return (
    <div className="container not-found" data-testid="not-found">
      <h1>Page not found</h1>
      <p>The page you were looking for has moved or never existed.</p>
      <Link to="/" className="btn btn-dark">Back to the homepage</Link>
    </div>
  );
}
