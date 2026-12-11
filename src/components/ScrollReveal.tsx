import { ElementType, ReactNode, useEffect, useRef, useState } from 'react';

interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  as?: 'div' | 'section' | 'article';
  ariaLabel?: string;
}

export function ScrollReveal({
  children,
  className = '',
  delayMs = 0,
  as = 'div',
  ariaLabel,
}: ScrollRevealProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [revealed, setRevealed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
    return false;
  });

  useEffect(() => {
    if (revealed) return;
    const node = ref.current;
    if (!node) {
      setRevealed(true);
      return;
    }

    // Immediate reveal if already visible in initial viewport
    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      const raf = requestAnimationFrame(() => setRevealed(true));
      return () => cancelAnimationFrame(raf);
    }

    if (typeof IntersectionObserver === 'undefined') {
      setRevealed(true);
      return;
    }

    let safetyTimer: number | undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setRevealed(true);
            observer.disconnect();
            if (safetyTimer) window.clearTimeout(safetyTimer);
            break;
          }
        }
      },
      {
        threshold: 0.06,
        rootMargin: '0px 0px -12px 0px',
      }
    );

    observer.observe(node);

    // Guarantee visibility even in unusual scroll containers or print previews
    safetyTimer = window.setTimeout(() => {
      setRevealed(true);
      observer.disconnect();
    }, 900);

    return () => {
      observer.disconnect();
      if (safetyTimer) window.clearTimeout(safetyTimer);
    };
  }, [revealed]);

  const Component = as as ElementType;

  return (
    <Component
      ref={ref}
      aria-label={ariaLabel}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`scroll-reveal ${revealed ? 'is-revealed' : ''} ${className}`}
    >
      {children}
    </Component>
  );
}
