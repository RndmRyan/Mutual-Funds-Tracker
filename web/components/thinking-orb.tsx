"use client";

import { useEffect, useRef } from "react";

/*
 * "Thinking orb": a quiet loop in the hero that mirrors what the app does with data.
 * Scattered points -> a tidy grid -> gathered into a turning sphere -> joined by lines -> scattered again.
 * Cheap by design: ~70 points, ~30 fps, paused off screen or in a hidden tab, and a single still
 * frame (no motion at all) under prefers-reduced-motion.
 */

const N = 72;
const PHASES = [3.2, 2.6, 2.8, 4.6, 2.2]; // scatter, organise, gather, connect, release (seconds)
const CYCLE = PHASES.reduce((a, b) => a + b, 0);
const FRAME = 1000 / 30;

type P = { x: number; y: number };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const mix = (a: P, b: P, t: number): P => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export function ThinkingOrb({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const color = getComputedStyle(canvas).color || "#7030A0";

    const rnd = seeded(7);
    const scatter: P[] = Array.from({ length: N }, () => ({ x: rnd() * 2 - 1, y: rnd() * 2 - 1 }));
    const drift = Array.from({ length: N }, () => ({ a: rnd() * Math.PI * 2, s: 0.4 + rnd() * 0.6 }));
    const cols = 9;
    const grid: P[] = Array.from({ length: N }, (_, i) => ({
      x: ((i % cols) / (cols - 1)) * 1.3 - 0.65,
      y: (Math.floor(i / cols) / (Math.ceil(N / cols) - 1)) * 1.3 - 0.65,
    }));
    // Fibonacci sphere, projected each frame with a slow turn.
    const sphere = Array.from({ length: N }, (_, i) => {
      const y = 1 - (i / (N - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const th = i * Math.PI * (3 - Math.sqrt(5));
      return { x: Math.cos(th) * r, y, z: Math.sin(th) * r };
    });

    let w = 0, h = 0, dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (time: number) => {
      const t = (time / 1000) % CYCLE;
      let phase = 0, acc = 0;
      while (phase < PHASES.length - 1 && t >= acc + PHASES[phase]) acc += PHASES[phase++];
      const k = ease(Math.min(1, (t - acc) / PHASES[phase]));
      const turn = time / 9000;
      const cos = Math.cos(turn), sin = Math.sin(turn);
      const R = Math.min(w, h) * 0.36;
      const cx = w / 2, cy = h / 2;

      const sp = sphere.map((p) => ({ x: p.x * cos + p.z * sin, y: p.y, z: -p.x * sin + p.z * cos }));
      const wander = scatter.map((p, i) => ({
        x: p.x + Math.cos(drift[i].a + time / 2400) * 0.05 * drift[i].s,
        y: p.y + Math.sin(drift[i].a + time / 2600) * 0.05 * drift[i].s,
      }));
      const ball = sp.map((p) => ({ x: p.x, y: p.y }));
      const from = [wander, wander, grid, ball, ball][phase];
      const to = [wander, grid, ball, ball, wander][phase];
      const pts = from.map((p, i) => mix(p, to[i], k));
      const depth = sp.map((p) => (p.z + 1) / 2); // 0 back .. 1 front
      const onBall = phase === 2 ? k : phase === 3 ? 1 : phase === 4 ? 1 - k : 0;
      const lines = phase === 3 ? Math.min(1, k * 1.6) : phase === 4 ? 1 - k : 0;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;

      if (lines > 0) {
        ctx.lineWidth = 0.8;
        for (let i = 0; i < N; i++) {
          for (let j = i + 1; j < N; j++) {
            const dx = pts[i].x - pts[j].x, dy = pts[i].y - pts[j].y;
            const d = dx * dx + dy * dy;
            if (d > 0.16) continue;
            ctx.globalAlpha = lines * (1 - d / 0.16) * 0.45 * (0.35 + 0.65 * Math.min(depth[i], depth[j]));
            ctx.beginPath();
            ctx.moveTo(cx + pts[i].x * R, cy + pts[i].y * R);
            ctx.lineTo(cx + pts[j].x * R, cy + pts[j].y * R);
            ctx.stroke();
          }
        }
      }
      for (let i = 0; i < N; i++) {
        const z = 1 - onBall + onBall * depth[i];
        ctx.globalAlpha = 0.25 + 0.6 * z;
        ctx.beginPath();
        ctx.arc(cx + pts[i].x * R, cy + pts[i].y * R, 1.2 + 1.6 * z, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    if (still) {
      // Motion off: one still frame of the connected orb.
      draw((PHASES[0] + PHASES[1] + PHASES[2] + PHASES[3] * 0.8) * 1000);
      return () => ro.disconnect();
    }

    let raf = 0, last = 0, visible = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < FRAME) return;
      last = now;
      draw(now);
    };
    const update = () => {
      cancelAnimationFrame(raf);
      if (visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; update(); });
    io.observe(canvas);
    document.addEventListener("visibilitychange", update);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none text-brand ${className}`} />;
}
