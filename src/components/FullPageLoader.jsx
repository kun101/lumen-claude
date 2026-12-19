import React from 'react';

export default function FullPageLoader() {
  return (
    <div className="page-loader" role="status" aria-live="polite">
      <div className="spinner-border" aria-hidden="true" />
      <p>Loading Lumen Prints…</p>
    </div>
  );
}
