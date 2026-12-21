"use client";

import { useEffect, useRef, useState } from "react";

const WIDTH = 1180; // the desktop width the dashboard is laid out at, then scaled to fit

/**
 * A desktop screen, cut off below and fading out: the real dashboard laid out at desktop width and
 * scaled down to the space it has, so a phone shows the same desktop view, only smaller.
 * Decorative: inert, hidden from assistive tech (the copy beside it says what it shows).
 */
export function ScreenPreview({ children, url }: { children: React.ReactNode; url: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setScale(Math.min(1, e.contentRect.width / WIDTH)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className="screen" aria-hidden>
      <div className="screen-bar">
        <span className="screen-dots"><i /><i /><i /></span>
        <span className="screen-url">{url}</span>
      </div>
      <div className="screen-crop" style={{ height: scale ? 560 * scale : undefined }}>
        <div inert className="screen-page" style={{ width: WIDTH, transform: `scale(${scale || 0.0001})`, opacity: scale ? 1 : 0 }}>
          {children}
        </div>
      </div>
    </div>
  );
}
