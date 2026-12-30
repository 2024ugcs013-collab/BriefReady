"use client";

import { useEffect, useRef } from "react";

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  glow: boolean;
  swirl: number;
  phase: number;
}

/* Soft pastel lavender, ice blue, white, and mint palettes */
const PALETTES = {
  primary: ["#C9C9FF", "#E6F4FF", "#FFFFFF", "#B8F0E5", "#A5B0F5"],
  emerald: ["#B8F0E5", "#8ADFD0", "#E6F4FF", "#FFFFFF"],
  amber: ["#FDE68A", "#FEF3C7", "#FFFFFF", "#E6F4FF"],
  coral: ["#FBC4CC", "#FDE2E7", "#FFFFFF", "#C9C9FF"],
} as const;

type PaletteKey = keyof typeof PALETTES;

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function detectPalette(el: HTMLElement): PaletteKey {
  const txt = (el.textContent ?? "").toLowerCase();
  const cls = el.className.toString().toLowerCase();
  if (cls.includes("confirmed") || txt.includes("confirmed") || txt.includes("resolve") || txt.includes("promote")) {
    return "emerald";
  }
  if (cls.includes("unclear") || txt.includes("unclear")) {
    return "amber";
  }
  if (cls.includes("missing") || txt.includes("missing")) {
    return "coral";
  }
  return "primary";
}

function classifyControl(el: HTMLElement): "dissolve" | "burst" | null {
  if (el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true") {
    return null;
  }

  if (
    el.matches(
      ".btn-audit, .tab-btn, .workflow-card, .scenario-chip, .filter-pill, .topbar-back",
    )
  ) {
    return "dissolve";
  }

  if (
    el.matches(
      "button, a.btn-ghost, a.footer-link, [role='button']",
    )
  ) {
    return "burst";
  }

  return null;
}

/**
 * Gentle, refined pastel button dissolve layer — fewer, smaller, softer particles
 * with short outward drift so buttons dissolve smoothly instead of exploding.
 */
export default function ParticleDissolveLayer() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      canvas.style.width = `${window.innerWidth}px`;
      canvas.style.height = `${window.innerHeight}px`;
    };

    const startLoop = () => {
      if (rafRef.current !== null) return;

      const tick = (now: number) => {
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          rafRef.current = null;
          return;
        }

        const dt = Math.min(
          0.05,
          lastTimeRef.current ? (now - lastTimeRef.current) / 1000 : 0.016,
        );
        lastTimeRef.current = now;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = canvas.width / dpr;
        const h = canvas.height / dpr;

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const alive: BurstParticle[] = [];
        for (const p of particlesRef.current) {
          p.life += dt;
          if (p.life >= p.maxLife) continue;

          const progress = p.life / p.maxLife;
          p.vx += Math.sin(p.life * 4 + p.phase) * p.swirl * dt;
          p.vy += (Math.cos(p.life * 3.5 + p.phase) * p.swirl * 0.35 - 10) * dt;
          p.vx *= 0.94;
          p.vy *= 0.945;
          p.x += p.vx * dt;
          p.y += p.vy * dt;

          const alpha =
            progress < 0.18
              ? progress / 0.18
              : Math.pow(1 - (progress - 0.18) / 0.82, 1.7);
          const radius = Math.max(0.45, p.size * (1 - progress * 0.45));

          ctx.globalAlpha = Math.max(0, Math.min(0.68, alpha * 0.68));
          ctx.fillStyle = p.color;
          if (p.glow) {
            ctx.shadowBlur = 7;
            ctx.shadowColor = p.color;
          } else {
            ctx.shadowBlur = 0;
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
          ctx.fill();
          alive.push(p);
        }

        ctx.restore();
        particlesRef.current = alive;

        if (alive.length > 0) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          lastTimeRef.current = 0;
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    const spawnFromRect = (
      rect: DOMRect,
      kind: "dissolve" | "burst",
      paletteKey: PaletteKey,
    ) => {
      const palette = PALETTES[paletteKey];
      // Much softer counts, tighter scatter, slower drift
      const count = kind === "dissolve" ? 22 : 10;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      for (let i = 0; i < count; i += 1) {
        const side = Math.floor(Math.random() * 4);
        let x: number;
        let y: number;

        if (side === 0) {
          x = rect.left + Math.random() * rect.width;
          y = rect.top;
        } else if (side === 1) {
          x = rect.left + Math.random() * rect.width;
          y = rect.bottom;
        } else if (side === 2) {
          x = rect.left;
          y = rect.top + Math.random() * rect.height;
        } else {
          x = rect.right;
          y = rect.top + Math.random() * rect.height;
        }

        const angle = Math.atan2(y - cy, x - cx) + (Math.random() - 0.5) * 0.5;
        const speed = kind === "dissolve" ? 16 + Math.random() * 38 : 12 + Math.random() * 24;
        const color = palette[Math.floor(Math.random() * palette.length)] ?? "#C9C9FF";

        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - (kind === "dissolve" ? 10 : 6),
          size: kind === "dissolve" ? 1.1 + Math.random() * 1.1 : 0.9 + Math.random() * 0.85,
          life: 0,
          maxLife: kind === "dissolve" ? 0.58 + Math.random() * 0.28 : 0.36 + Math.random() * 0.16,
          color,
          glow: i % 2 === 0,
          swirl: (Math.random() > 0.5 ? 1 : -1) * (kind === "dissolve" ? 12 : 6),
          phase: Math.random() * Math.PI * 2,
        });
      }

      startLoop();
    };

    const handleClick = (event: MouseEvent) => {
      if (prefersReducedMotion()) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const control = target.closest(
        "button, a.btn-audit, a.btn-ghost, a.footer-link, [role='button']",
      ) as HTMLElement | null;
      if (!control) return;

      // Avoid double-particle bursts when clicking the hero illustration itself
      if (control.classList.contains("scene-particle-host")) return;

      const kind = classifyControl(control);
      if (!kind) return;

      const rect = control.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const animClass =
        kind === "dissolve" ? "is-particle-dissolving" : "is-particle-bursting";
      control.classList.remove("is-particle-dissolving", "is-particle-bursting");
      void control.offsetWidth;
      control.classList.add(animClass);
      window.setTimeout(() => {
        control.classList.remove(animClass);
      }, kind === "dissolve" ? 390 : 230);

      spawnFromRect(rect, kind, detectPalette(control));
    };

    resize();
    window.addEventListener("resize", resize);
    document.addEventListener("click", handleClick, { capture: true });

    return () => {
      window.removeEventListener("resize", resize);
      document.removeEventListener("click", handleClick, { capture: true });
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="particle-dissolve-overlay"
      aria-hidden="true"
    />
  );
}
