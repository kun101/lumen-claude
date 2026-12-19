import React from 'react';
import { imageSources } from '../lib/image.js';

// An image of a master (`/images/...png`) shown at the CSS widths in `sizes` (see SIZES): a <picture>
// with one derived version per range of viewport widths (imageSources), or a plain <img> where one
// version fits every viewport. The <picture> has `display: contents` (app.css), so the <img> is laid
// out and styled exactly as it would be on its own. Other props go to the <img>.
export default function Picture({ src, sizes, ...props }) {
  const { sources, img } = imageSources(src, sizes);
  const image = <img {...img} {...props} />;
  if (!sources.length) return image;
  return (
    <picture>
      {sources.map((source) => (
        <source key={source.media} media={source.media} srcSet={source.srcSet} />
      ))}
      {image}
    </picture>
  );
}
