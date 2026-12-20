import React from 'react';
import { imageSources } from '../lib/image.js';

// An image of a master (`/images/...png`) shown at the CSS widths in `sizes` (see SIZES): a <picture>
// with one derived version per range of viewport widths (imageSources), or a plain <img> where one
// version fits every viewport. The <picture> has `display: contents` (app.css), so the <img> is laid
// out and styled exactly as it would be on its own. Other props go to the <img>.
// With `avif`, browsers that support AVIF get AVIF copies where there are any (see imageSources).
export default function Picture({ src, sizes, avif = false, ...props }) {
  const { sources, img } = imageSources(src, sizes, avif);
  const image = <img {...img} {...props} />;
  if (!sources.length) return image;
  return (
    <picture>
      {sources.map((source) => (
        <source key={`${source.media} ${source.type}`} media={source.media} type={source.type} srcSet={source.srcSet} />
      ))}
      {image}
    </picture>
  );
}
