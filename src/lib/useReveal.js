import { useEffect } from 'react';

// Fade sections in as they scroll into view.
export function useReveal() {
  useEffect(() => {
    const reveal = () => {
      document.querySelectorAll('.reveal').forEach((el, i) => {
        const top = el.getBoundingClientRect().top;
        if (top < window.innerHeight - 40) {
          el.classList.add('is-visible');
          el.style.transitionDelay = `${(i % 4) * 60}ms`;
        }
      });
    };
    reveal();
    window.addEventListener('scroll', reveal);
    window.addEventListener('resize', reveal);
    return () => {
      window.removeEventListener('scroll', reveal);
      window.removeEventListener('resize', reveal);
    };
  });
}
