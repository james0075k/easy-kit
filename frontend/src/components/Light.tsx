'use client';
import { useEffect, useRef } from 'react';

/** The daylight behind the panes. Scrolling moves it in CSS alone. This adds the gentle lean towards a mouse. */
export function Light() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Touch screens have no pointer to follow, so phones do no work here at all.
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let timer = 0,
      x = 0,
      y = 0;
    // Aim about ten times a second. The CSS transition glides in between without using the main thread.
    const aim = () => {
      timer = 0;
      // Set on this element, not on the page, so that only the two sheets are worked out again.
      box.current?.style.setProperty('--px', ((x / innerWidth) * 2 - 1).toFixed(2));
      box.current?.style.setProperty('--py', ((y / innerHeight) * 2 - 1).toFixed(2));
    };
    const move = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      if (!timer && !still.matches) timer = window.setTimeout(aim, 100);
    };
    addEventListener('pointermove', move, { passive: true });
    return () => {
      removeEventListener('pointermove', move);
      clearTimeout(timer);
    };
  }, []);
  return (
    <div className="light" ref={box} aria-hidden="true">
      <i className="glow" />
      <i className="beams" />
    </div>
  );
}
