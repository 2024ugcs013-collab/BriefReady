"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ShieldAlert, ShieldCheck, Sparkles, WifiOff } from "lucide-react";
import type { AuditTransparency, PlaybookRetrievalResult } from "@/types/briefready";

interface AuditTransparencyPillProps {
  transparency: AuditTransparency;
  playbook?: PlaybookRetrievalResult;
  scrubCount?: number;
}

const MODE_LABELS = {
  gemini: "Gemini AI · Guardrailed",
  fallback: "Fallback Rules",
  offline_rules: "Offline Rules",
} as const;

export default function AuditTransparencyPill({
  transparency,
  playbook,
  scrubCount = 0,
}: AuditTransparencyPillProps) {
  const [open, setOpen] = useState(false);

  const ModeIcon =
    transparency.executionMode === "gemini"
      ? Sparkles
      : transparency.executionMode === "fallback"
        ? ShieldAlert
        : WifiOff;

  return (
    <div className="transparency-wrap">
      <button
        type="button"
        className={`transparency-pill transparency-pill--${transparency.executionMode}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
      >
        <ModeIcon size={14} aria-hidden="true" />
        <span>{MODE_LABELS[transparency.executionMode]}</span>
        <span className="transparency-meta">{transparency.latencyMs}ms</span>
        {transparency.hallucinationsBlocked > 0 && (
          <span className="blocker-pill blocker-pill--ok">
            <ShieldCheck size={11} aria-hidden="true" />
            {transparency.hallucinationsBlocked} blocked
          </span>
        )}
        <ChevronDown
          size={14}
          aria-hidden="true"
          style={{
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 180ms ease",
          }}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="transparency-popover"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.18 }}
          >
            <h4>Audit Transparency & Verification</h4>
            <div className="transparency-row">
              <span>Execution mode</span>
              <strong>{MODE_LABELS[transparency.executionMode]}</strong>
            </div>
            {transparency.model && (
              <div className="transparency-row">
                <span>Model</span>
                <strong>{transparency.model}</strong>
              </div>
            )}
            <div className="transparency-row">
              <span>Latency</span>
              <strong>{transparency.latencyMs} ms</strong>
            </div>
            {playbook && (
              <div className="transparency-row">
                <span>Playbook domain</span>
                <strong>
                  {playbook.selectedDomain} ({Math.round(playbook.domainConfidence * 100)}%)
                </strong>
              </div>
            )}
            <div className="transparency-row">
              <span>Hallucinations blocked</span>
              <strong>{transparency.hallucinationsBlocked}</strong>
            </div>
            {scrubCount > 0 && (
              <div className="transparency-row">
                <span>PII tokens scrubbed</span>
                <strong>{scrubCount} (restored locally)</strong>
              </div>
            )}
            {transparency.retriedJsonRepair && (
              <div className="transparency-row">
                <span>JSON repair retry</span>
                <strong>Yes</strong>
              </div>
            )}
            {transparency.fallbackReason && (
              <div className="transparency-note">
                Fallback note: {transparency.fallbackReason}
              </div>
            )}
            {transparency.warnings.length > 0 && (
              <div className="transparency-note">
                {transparency.warnings.join(" ")}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
