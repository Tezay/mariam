import { useEffect } from 'react';
import { useLocation } from 'react-router';

// Long enough for a page to load what it shows, short enough not to jump later.
const WAIT_MS = 5000;

/**
 * Brings the element named by the address's fragment (`#capacity`) into view,
 * once the page has drawn it: a section often waits for its data.
 */
export function useScrollToHash() {
  const { hash, key } = useLocation();

  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1));
    if (!id) return;

    const reveal = () => {
      const target = document.getElementById(id);
      if (!target) return false;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      return true;
    };
    if (reveal()) return;

    const observer = new MutationObserver(() => {
      if (reveal()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    const timer = setTimeout(() => observer.disconnect(), WAIT_MS);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [hash, key]);
}
