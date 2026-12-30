"use client";

import { useCallback, useEffect, useRef, type ReactNode } from "react";

interface SceneParticle {
  hx: number;
  hy: number;
  sx: number;
  sy: number;
  color: string;
  size: number;
  depth: number;
  wavePos: number;
  orbitAngle: number;
  orbitSpeed: number;
  drift: number;
  phase: number;
  glow: boolean;
}

const PAD = 110;
const INTACT_MS = 900;
const DISINTEGRATE_MS = 1700;
const SCATTER_MS = 1150;
const REASSEMBLE_MS = 1950;
const TOTAL_MS = INTACT_MS + DISINTEGRATE_MS + SCATTER_MS + REASSEMBLE_MS;
const HOVER_COOLDOWN_MS = 1800;

const GLOBAL_GLOW = ["#C9C9FF", "#B8F0E5", "#E6F4FF", "#FFFFFF", "#9ED5F5", "#A7B2F5"];

const PARTICLE_GROUPS: Array<{
  selector: string;
  density: number;
  palette: readonly string[];
  minCount: number;
  maxCount: number;
  elliptical?: boolean;
}> = [
  {
    selector: ".scene3d-glow-platform",
    density: 0.0045,
    palette: ["#B8F0E5", "#C9C9FF", "#E6F4FF", "#9ED5F5"],
    minCount: 44,
    maxCount: 72,
    elliptical: true,
  },
  {
    selector: ".doc3d-slab",
    density: 0.0042,
    palette: ["#FFFFFF", "#E6F4FF", "#C9C9FF", "#B8F0E5", "#A7B2F5", "#9ED5F5"],
    minCount: 200,
    maxCount: 260,
  },
  {
    selector: ".float-req-card--one",
    density: 0.011,
    palette: ["#B8F0E5", "#7FD8CA", "#E6F4FF", "#FFFFFF"],
    minCount: 48,
    maxCount: 68,
  },
  {
    selector: ".float-req-card--two",
    density: 0.011,
    palette: ["#FDE68A", "#FEF3C7", "#C9C9FF", "#FFFFFF"],
    minCount: 48,
    maxCount: 68,
  },
  {
    selector: ".float-req-card--three",
    density: 0.011,
    palette: ["#F9B4BE", "#FCD5DC", "#C9C9FF", "#FFFFFF"],
    minCount: 48,
    maxCount: 68,
  },
  {
    selector: ".ai-speech",
    density: 0.007,
    palette: ["#FFFFFF", "#E6F4FF", "#C9C9FF", "#B8F0E5"],
    minCount: 56,
    maxCount: 82,
  },
  {
    selector: ".ai-bot-svg",
    density: 0.0072,
    palette: ["#FFFFFF", "#E6F4FF", "#C9C9FF", "#B8F0E5", "#9ED5F5", "#A5B0F0"],
    minCount: 155,
    maxCount: 210,
    elliptical: true,
  },
  {
    selector: ".ai-bot-ring",
    density: 0.018,
    palette: ["#B8F0E5", "#9ED5F5", "#C9C9FF"],
    minCount: 24,
    maxCount: 38,
    elliptical: true,
  },
];

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function sampleWholeScene(stageEl: HTMLElement): {
  particles: SceneParticle[];
  width: number;
  height: number;
} {
  const stageRect = stageEl.getBoundingClientRect();
  const width = Math.max(320, stageRect.width);
  const height = Math.max(300, stageRect.height);
  const cx = width / 2;
  const cy = height / 2;
  const particles: SceneParticle[] = [];

  for (const group of PARTICLE_GROUPS) {
    const el = stageEl.querySelector(group.selector) as HTMLElement | null;
    if (!el) continue;

    const r = el.getBoundingClientRect();
    const rx = r.left - stageRect.left;
    const ry = r.top - stageRect.top;
    const rw = r.width;
    const rh = r.height;
    if (rw < 4 || rh < 4) continue;

    const estimated = Math.round(rw * rh * group.density);
    const count = Math.max(group.minCount, Math.min(group.maxCount, estimated));

    for (let i = 0; i < count; i += 1) {
      let hx: number;
      let hy: number;

      if (group.elliptical) {
        const a = Math.random() * Math.PI * 2;
        const rad = Math.sqrt(Math.random());
        hx = rx + rw / 2 + Math.cos(a) * (rw / 2) * rad;
        hy = ry + rh / 2 + Math.sin(a) * (rh / 2) * rad;
      } else {
        const onEdge = i < count * 0.34;
        if (onEdge) {
          const side = Math.floor(Math.random() * 4);
          if (side === 0) {
            hx = rx + Math.random() * rw;
            hy = ry + Math.random() * 5;
          } else if (side === 1) {
            hx = rx + Math.random() * rw;
            hy = ry + rh - Math.random() * 5;
          } else if (side === 2) {
            hx = rx + Math.random() * 5;
            hy = ry + Math.random() * rh;
          } else {
            hx = rx + rw - Math.random() * 5;
            hy = ry + Math.random() * rh;
          }
        } else {
          hx = rx + Math.random() * rw;
          hy = ry + Math.random() * rh;
        }
      }

      const dx = hx - cx;
      const dy = hy - cy;
      const dist = Math.hypot(dx, dy) || 1;
      const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.95;
      const spread = 60 + Math.random() * 145 + dist * 0.28;
      const useGlobal = Math.random() < 0.24;
      const palette = useGlobal ? GLOBAL_GLOW : group.palette;
      const color = palette[Math.floor(Math.random() * palette.length)] ?? "#60a5fa";

      const diag = Math.max(0, Math.min(1, (hx / width) * 0.58 + (hy / height) * 0.42));

      particles.push({
        hx,
        hy,
        sx: cx + Math.cos(angle) * spread,
        sy: cy + Math.sin(angle) * spread - 10 + (Math.random() - 0.5) * 40,
        color,
        size: 1.2 + Math.random() * 2.4,
        depth: 0.65 + Math.random() * 0.7,
        wavePos: Math.max(0, Math.min(0.92, diag * 0.74 + Math.random() * 0.16)),
        orbitAngle: angle,
        orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.75 + Math.random() * 1.1),
        drift: 14 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
        glow: i % 3 === 0,
      });
    }
  }

  return { particles, width, height };
}

function applyDissolveMask(el: HTMLElement | null, pct: number) {
  if (!el) return;
  if (pct <= -15) {
    el.style.maskImage = "none";
    el.style.webkitMaskImage = "none";
    el.style.opacity = "1";
    return;
  }
  if (pct >= 120) {
    el.style.opacity = "0";
    return;
  }
  const stopA = Math.max(0, pct - 14).toFixed(1);
  const stopB = Math.max(0, pct + 10).toFixed(1);
  const grad = `linear-gradient(125deg, transparent 0%, transparent ${stopA}%, #000 ${stopB}%, #000 100%)`;
  el.style.opacity = "1";
  el.style.maskImage = grad;
  el.style.webkitMaskImage = grad;
}

function clearMask(el: HTMLElement | null) {
  if (!el) return;
  el.style.maskImage = "none";
  el.style.webkitMaskImage = "none";
  el.style.opacity = "1";
  el.style.filter = "none";
}

interface SceneParticleEffectProps {
  children: ReactNode;
}

export default function SceneParticleEffect({ children }: SceneParticleEffectProps) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const isPlayingRef = useRef(false);
  const hasAutoPlayedRef = useRef(false);
  const initialDoneRef = useRef(false);
  const cooldownUntilRef = useRef(0);
  const pointerInsideRef = useRef(false);
  const hoverConsumedRef = useRef(false);

  const stopAnimation = useCallback((markCompleted = false) => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    clearMask(contentRef.current);
    isPlayingRef.current = false;
    if (markCompleted) {
      initialDoneRef.current = true;
      cooldownUntilRef.current = performance.now() + HOVER_COOLDOWN_MS;
    }
  }, []);

  const playSequence = useCallback(
    (skipInitialPause = false) => {
      if (prefersReducedMotion()) return;
      const contentEl = contentRef.current;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!contentEl || !canvas || !ctx) return;

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }

      const { particles, width, height } = sampleWholeScene(contentEl);
      if (particles.length === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = width + PAD * 2;
      const ch = height + PAD * 2;
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
      canvas.style.width = `${cw}px`;
      canvas.style.height = `${ch}px`;

      isPlayingRef.current = true;

      const startOffset = skipInitialPause ? INTACT_MS : 0;
      const t0 = performance.now() - startOffset;
      const cx = width / 2;
      const cy = height / 2;

      const disintegrateEnd = INTACT_MS + DISINTEGRATE_MS;
      const scatterEnd = disintegrateEnd + SCATTER_MS;

      const frame = (now: number) => {
        const elapsed = now - t0;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cw, ch);

        if (elapsed >= TOTAL_MS) {
          ctx.restore();
          stopAnimation(true);
          return;
        }

        if (elapsed < INTACT_MS) {
          clearMask(contentEl);
          ctx.restore();
          rafRef.current = requestAnimationFrame(frame);
          return;
        }

        if (elapsed < disintegrateEnd) {
          const p = (elapsed - INTACT_MS) / DISINTEGRATE_MS;
          const wipePct = -14 + p * 134;
          applyDissolveMask(contentEl, wipePct);

          const seamX = PAD + width * Math.max(-0.1, Math.min(1.1, p * 1.12 - 0.06));
          const grad = ctx.createLinearGradient(seamX - 38, 0, seamX + 38, 0);
          grad.addColorStop(0, "rgba(230, 244, 255, 0)");
          grad.addColorStop(0.5, "rgba(201, 201, 255, 0.28)");
          grad.addColorStop(1, "rgba(184, 240, 229, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(seamX - 38, PAD - 12, 76, height + 24);
        } else if (elapsed < scatterEnd) {
          contentEl.style.opacity = "0";
        } else {
          const p = (elapsed - scatterEnd) / REASSEMBLE_MS;
          const wipePct = 120 - p * 138;
          applyDissolveMask(contentEl, wipePct);
        }

        for (let i = 0; i < particles.length; i += 1) {
          const pt = particles[i];
          if (!pt) continue;

          let drawX = pt.hx;
          let drawY = pt.hy;
          let alpha = 0;
          let radius = pt.size;

          if (elapsed < disintegrateEnd) {
            const raw = (elapsed - INTACT_MS) / DISINTEGRATE_MS;
            const local = Math.max(
              0,
              Math.min(1, (raw - pt.wavePos * 0.72) / Math.max(0.24, 1 - pt.wavePos * 0.72)),
            );
            if (local <= 0) continue;

            const t = easeOutCubic(local);
            const curl = Math.sin(local * Math.PI) * 22 * pt.depth;
            drawX = pt.hx + (pt.sx - pt.hx) * t + Math.cos(pt.phase + local * 3.5) * curl;
            drawY =
              pt.hy +
              (pt.sy - pt.hy) * t +
              Math.sin(pt.phase + local * 3.5) * curl * 0.65;
            alpha = Math.min(1, local * 4.5);
            radius = pt.size * pt.depth * (0.85 + Math.sin(local * Math.PI) * 0.45);
          } else if (elapsed < scatterEnd) {
            const raw = (elapsed - disintegrateEnd) / SCATTER_MS;
            const ang = pt.orbitAngle + raw * Math.PI * 1.15 * pt.orbitSpeed;
            const breathe = 1 + Math.sin(raw * Math.PI * 2 + pt.phase) * 0.12;
            const baseDist = Math.hypot(pt.sx - cx, pt.sy - cy);
            drawX = cx + Math.cos(ang) * baseDist * breathe;
            drawY =
              cy +
              Math.sin(ang) * baseDist * 0.8 * breathe +
              Math.sin(raw * Math.PI * 2.5 + pt.phase) * pt.drift * 0.4;
            alpha = 0.78 + Math.sin(raw * Math.PI * 3 + pt.phase) * 0.2;
            radius = pt.size * pt.depth;
          } else {
            const raw = (elapsed - scatterEnd) / REASSEMBLE_MS;
            const stagger = (1 - pt.wavePos) * 0.36;
            const local = Math.max(
              0,
              Math.min(1, (raw - stagger) / Math.max(0.28, 1 - stagger)),
            );
            const t = easeInOutQuart(local);

            const angEnd = pt.orbitAngle + Math.PI * 1.15 * pt.orbitSpeed;
            const baseDist = Math.hypot(pt.sx - cx, pt.sy - cy);
            const fromX = cx + Math.cos(angEnd) * baseDist;
            const fromY =
              cy +
              Math.sin(angEnd) * baseDist * 0.8 +
              Math.sin(Math.PI * 2.5 + pt.phase) * pt.drift * 0.4;

            const arcLift = Math.sin(local * Math.PI) * 24;
            drawX = fromX + (pt.hx - fromX) * t + Math.cos(pt.phase) * arcLift;
            drawY = fromY + (pt.hy - fromY) * t - Math.sin(local * Math.PI) * 16;
            alpha = local > 0.84 ? Math.max(0, 1 - (local - 0.84) / 0.16) : 0.94;
            radius = pt.size * pt.depth * (1.05 - local * 0.35);
          }

          if (alpha <= 0.02) continue;

          ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
          ctx.fillStyle = pt.color;
          if (pt.glow) {
            ctx.shadowBlur = 10 * pt.depth;
            ctx.shadowColor = pt.color;
          } else {
            ctx.shadowBlur = 0;
          }

          ctx.beginPath();
          ctx.arc(drawX + PAD, drawY + PAD, Math.max(0.6, radius), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
        rafRef.current = requestAnimationFrame(frame);
      };

      rafRef.current = requestAnimationFrame(frame);
    },
    [stopAnimation],
  );

  useEffect(() => {
    const host = outerRef.current;
    if (!host || prefersReducedMotion()) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && !hasAutoPlayedRef.current) {
          hasAutoPlayedRef.current = true;
          window.requestAnimationFrame(() => {
            playSequence(false);
          });
          observer.disconnect();
        }
      },
      { threshold: 0.25 },
    );

    observer.observe(host);

    return () => {
      observer.disconnect();
      stopAnimation(false);
    };
  }, [playSequence, stopAnimation]);

  function handlePointerEnter(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    pointerInsideRef.current = true;

    if (!initialDoneRef.current) return;
    if (hoverConsumedRef.current) return;
    if (isPlayingRef.current) return;
    if (performance.now() < cooldownUntilRef.current) return;

    hoverConsumedRef.current = true;
    playSequence(true);
  }

  function handlePointerLeave(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse") return;
    pointerInsideRef.current = false;
    hoverConsumedRef.current = false;
  }

  function handleReplay(skipPause = true) {
    if (isPlayingRef.current) return;
    playSequence(skipPause);
  }

  return (
    <div
      ref={outerRef}
      className="scene-particle-host"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onClick={() => handleReplay(true)}
      role="button"
      tabIndex={0}
      aria-label="Interactive illustration — hover or click to trigger particle disintegration and reassembly"
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleReplay(true);
        }
      }}
    >
      <div ref={contentRef} className="scene-particle-content">
        {children}
      </div>

      <canvas
        ref={canvasRef}
        className="scene-particle-canvas"
        aria-hidden="true"
      />
    </div>
  );
}
