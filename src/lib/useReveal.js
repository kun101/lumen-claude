import { useEffect } from 'react';

// Shows the `.reveal` elements that are on screen (they fade in).
export function revealInView() {
  // Measure every element first, then update them: interleaving reads and writes would force a
  // fresh layout for each element (very slow with long review lists). Elements never contain each
  // other, so updating one doesn't move another and the result is the same.
  const elements = document.querySelectorAll('.reveal');
  const limit = window.innerHeight - 40;
  const tops = Array.from(elements, (el) => el.getBoundingClientRect().top);
  elements.forEach((el, i) => {
    if (tops[i] < limit) {
      el.classList.add('is-visible');
      el.style.transitionDelay = `${(i % 4) * 60}ms`;
    }
  });
}

// Fade sections in as they scroll into view.
export function useReveal() {
  useEffect(() => {
    // A listener of its own, so removing it never removes another component's.
    const reveal = () => revealInView();
    reveal();
    window.addEventListener('scroll', reveal);
    window.addEventListener('resize', reveal);
    return () => {
      window.removeEventListener('scroll', reveal);
      window.removeEventListener('resize', reveal);
    };
  });
}
