import { useEffect, useRef } from 'react';

const GOLDEN_MOTES = [
  { left: '8%', top: '16%', size: 6, delay: '0s' },
  { left: '24%', top: '38%', size: 8, delay: '1.8s' },
  { left: '46%', top: '14%', size: 5, delay: '3.2s' },
  { left: '72%', top: '26%', size: 9, delay: '0.9s' },
  { left: '89%', top: '18%', size: 6, delay: '2.5s' },
  { left: '16%', top: '72%', size: 7, delay: '4.1s' },
  { left: '62%', top: '64%', size: 8, delay: '1.4s' },
  { left: '84%', top: '78%', size: 6, delay: '3.6s' },
];

/**
 * Dynamic ambient editorial silk & champagne background layer.
 * Uses GPU-composited transforms and throttled scroll parallax without backdrop-filter
 * so WebGL 3D canvases stay crisp and responsive.
 */
export function DynamicBackdrop() {
  const parallaxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const el = parallaxRef.current;
        if (!el) return;
        const shift = Math.min(window.scrollY * 0.08, 180);
        el.style.transform = `translate3d(0, ${-shift}px, 0)`;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      data-testid="dynamic-ambient-backdrop"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#FAF8F5]"
    >
      <div ref={parallaxRef} className="absolute -inset-12 will-change-transform">
        {/* Drifting warm champagne glow */}
        <div
          className="animate-silk-a absolute -left-24 -top-24 h-[560px] w-[560px] rounded-full opacity-55"
          style={{
            background:
              'radial-gradient(circle at 40% 40%, rgba(216, 185, 130, 0.42), rgba(235, 217, 184, 0.16) 55%, rgba(250, 248, 245, 0) 78%)',
          }}
        />

        {/* Drifting dusty rose-gold silk wash */}
        <div
          className="animate-silk-b absolute right-[-8%] top-[14%] h-[620px] w-[620px] rounded-full opacity-45"
          style={{
            background:
              'radial-gradient(circle at 55% 45%, rgba(212, 168, 164, 0.36), rgba(236, 216, 208, 0.14) 52%, rgba(250, 248, 245, 0) 76%)',
          }}
        />

        {/* Lower warm parchment & gold glow */}
        <div
          className="animate-silk-a absolute bottom-[-10%] left-[22%] h-[580px] w-[680px] rounded-full opacity-45"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(196, 160, 102, 0.28), rgba(239, 232, 220, 0.14) 55%, rgba(250, 248, 245, 0) 78%)',
          }}
        />

        {/* Flowing kinetic architectural gold silk ribbons */}
        <svg
          className="animate-wave-float absolute inset-0 h-[130%] w-full opacity-75"
          viewBox="0 0 1440 1200"
          fill="none"
          preserveAspectRatio="none"
        >
          <path
            d="M-120 210 C 260 110, 560 320, 960 220 C 1220 155, 1380 230, 1560 175"
            stroke="rgba(166, 130, 78, 0.22)"
            strokeWidth="1.4"
          />
          <path
            d="M-100 265 C 310 185, 640 370, 1020 275 C 1260 215, 1410 280, 1560 225"
            stroke="rgba(122, 40, 59, 0.14)"
            strokeWidth="1.1"
          />
          <path
            d="M-120 690 C 240 580, 620 790, 1010 660 C 1240 585, 1390 660, 1560 610"
            stroke="rgba(166, 130, 78, 0.20)"
            strokeWidth="1.3"
          />
          <path
            d="M-120 1010 C 290 910, 660 1110, 1080 990 C 1280 930, 1410 990, 1560 950"
            stroke="rgba(166, 130, 78, 0.18)"
            strokeWidth="1.2"
          />
        </svg>

        {/* Subtle golden champagne light motes */}
        {GOLDEN_MOTES.map((mote, i) => (
          <span
            key={i}
            className="animate-mote absolute rounded-full"
            style={{
              left: mote.left,
              top: mote.top,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              animationDelay: mote.delay,
              background: 'radial-gradient(circle, rgba(196,154,82,0.62), rgba(196,154,82,0))',
            }}
          />
        ))}
      </div>
    </div>
  );
}
