import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  color: string;
  rotation: number;
  vRot: number;
  wobblePhase: number;
  wobbleSpeed: number;
  alpha: number;
  isCircle: boolean;
}

const PALETTE = ['#FACC15', '#E10600', '#E7D4A3', '#F8FAFC', '#38BDF8', '#FB7185'];

export function ConfettiCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = parent.clientWidth;
    const height = parent.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const particles: Particle[] = [];

    const spawnCannon = (originX: number, originY: number, dirX: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle =
          dirX > 0
            ? -Math.PI * (0.28 + Math.random() * 0.24)
            : -Math.PI * (0.48 + Math.random() * 0.24);
        const speed = 6 + Math.random() * 9.5;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 5 + Math.random() * 5.5,
          aspect: 0.45 + Math.random() * 0.55,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.24,
          wobblePhase: Math.random() * Math.PI * 2,
          wobbleSpeed: 0.08 + Math.random() * 0.08,
          alpha: 1,
          isCircle: Math.random() < 0.22,
        });
      }
    };

    // Dual paddock cannons + celebratory top shimmer
    spawnCannon(width * 0.08, height * 0.72, 1, 38);
    spawnCannon(width * 0.92, height * 0.72, -1, 38);

    for (let i = 0; i < 28; i++) {
      particles.push({
        x: Math.random() * width,
        y: -12 - Math.random() * 140,
        vx: (Math.random() - 0.5) * 2.2,
        vy: 1.8 + Math.random() * 2.8,
        size: 5 + Math.random() * 5,
        aspect: 0.5 + Math.random() * 0.45,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.16,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleSpeed: 0.06 + Math.random() * 0.07,
        alpha: 1,
        isCircle: Math.random() < 0.28,
      });
    }

    const startTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      let alive = 0;
      for (const p of particles) {
        p.vy += 0.19; // gravity
        p.vx *= 0.986; // air drag
        p.wobblePhase += p.wobbleSpeed;
        p.x += p.vx + Math.sin(p.wobblePhase) * 0.75;
        p.y += p.vy;
        p.rotation += p.vRot;

        if (elapsed > 2600) {
          p.alpha = Math.max(0, p.alpha - 0.016);
        }

        if (p.alpha > 0.02 && p.y < height + 36) {
          alive++;
          ctx.save();
          ctx.globalAlpha = p.alpha;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;

          if (p.isCircle) {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const tilt = Math.cos(p.wobblePhase * 1.4);
            ctx.fillRect(
              -p.size * 0.5,
              -p.size * p.aspect * 0.5 * tilt,
              p.size,
              Math.max(1.8, Math.abs(p.size * p.aspect * tilt)),
            );
          }

          ctx.restore();
        }
      }

      if (alive > 0 && elapsed < 5200) {
        rafId = requestAnimationFrame(frame);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 h-full w-full"
    />
  );
}
