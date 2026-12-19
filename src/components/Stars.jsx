import React from 'react';

export default function Stars({ rating, label = true }) {
  const stars = [];
  for (let i = 1; i <= 5; i++) {
    let cls = 'fa-regular fa-star';
    if (rating >= i) cls = 'fa-solid fa-star';
    else if (rating >= i - 0.5) cls = 'fa-solid fa-star-half-stroke';
    stars.push(<i key={i} className={cls} aria-hidden="true" />);
  }
  return (
    <span className="stars" aria-label={label ? `Rated ${rating.toFixed(1)} out of 5` : undefined} role={label ? 'img' : undefined}>
      {stars}
    </span>
  );
}
