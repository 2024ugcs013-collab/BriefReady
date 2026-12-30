"use client";

import { motion } from "framer-motion";
import { AlertOctagon, CheckCircle2 } from "lucide-react";
import type { ReadinessSummary } from "@/types/briefready";

interface ReadinessMeterProps {
  readiness: ReadinessSummary;
}

const SIZE = 56;
const STROKE = 5;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function ReadinessMeter({ readiness }: ReadinessMeterProps) {
  const clampedScore = Math.max(0, Math.min(100, readiness.score));
  const targetOffset = CIRCUMFERENCE * (1 - clampedScore / 100);

  return (
    <div
      className="readiness-meter"
      role="status"
      aria-label={`Scope readiness ${clampedScore} percent, ${readiness.p0Blockers} P0 blockers`}
    >
      <div className="readiness-ring-box">
        <svg className="readiness-ring-svg" viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
          <defs>
            <linearGradient id="readiness-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5b6ef0" />
              <stop offset="55%" stopColor="#8685f0" />
              <stop offset="100%" stopColor="#26a99a" />
            </linearGradient>
            <filter id="readiness-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="1.4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="rgba(154, 158, 224, 0.28)"
            strokeWidth={STROKE}
          />
          <motion.circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={RADIUS}
            fill="none"
            stroke="url(#readiness-grad)"
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            filter="url(#readiness-glow)"
            initial={{ strokeDashoffset: CIRCUMFERENCE }}
            animate={{ strokeDashoffset: targetOffset }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
        <motion.span
          key={clampedScore}
          className="readiness-center"
          initial={{ scale: 0.85, opacity: 0.7 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.28 }}
        >
          {clampedScore}%
        </motion.span>
      </div>

      <div className="readiness-stats">
        <span className="readiness-title">Readiness</span>
        <div className="readiness-blockers">
          {readiness.p0Blockers > 0 ? (
            <span className="blocker-pill blocker-pill--danger">
              <AlertOctagon size={11} aria-hidden="true" />
              {readiness.p0Blockers} blocker{readiness.p0Blockers === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="blocker-pill blocker-pill--ok">
              <CheckCircle2 size={11} aria-hidden="true" />
              0 blockers
            </span>
          )}
          {readiness.p1Questions > 0 && (
            <span className="blocker-pill blocker-pill--warn">
              {readiness.p1Questions} P1
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
