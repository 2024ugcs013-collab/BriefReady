"use client";

import { motion } from "framer-motion";
import { CheckSquare, Quote, ShieldCheck } from "lucide-react";
import StatusIndicator, {
  provenanceToVariant,
} from "@/components/StatusIndicator";
import { BUCKET_META, type ChecklistItem } from "@/types/briefready";

interface DeliverablesChecklistTabProps {
  items: readonly ChecklistItem[];
  onToggleItem: (itemId: string) => void;
  onJumpToBrief: () => void;
}

export default function DeliverablesChecklistTab({
  items,
  onToggleItem,
  onJumpToBrief,
}: DeliverablesChecklistTabProps) {
  const confirmedItems = items.filter(
    (item) =>
      item.provenance === "confirmed_quote" ||
      item.provenance === "confirmed_edited",
  );

  const completedCount = confirmedItems.filter((item) => item.checked).length;
  const pct =
    confirmedItems.length > 0
      ? Math.round((completedCount / confirmedItems.length) * 100)
      : 0;

  return (
    <div>
      <div className="checklist-progress-card glass-card">
        <div className="checklist-progress-head">
          <strong>Confirmed Deliverables Progress</strong>
          <span>
            {completedCount} / {confirmedItems.length} complete ({pct}%)
          </span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Deliverables completion progress"
        >
          <motion.div
            className="progress-fill"
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          />
        </div>
      </div>

      <div className="brief-guardrail-banner">
        <ShieldCheck size={18} aria-hidden="true" />
        <span>
          <strong>Confirmed Only:</strong> Unconfirmed or assumed requirements never
          appear here. Only quote-verified or user-confirmed deliverables are listed.
        </span>
      </div>

      {confirmedItems.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <CheckSquare size={24} aria-hidden="true" />
          </div>
          <h3>No confirmed deliverables yet</h3>
          <p>
            BriefReady refused to invent deliverables that the client never requested.
            Ask the clarification questions or promote confirmed deliverables inside the
            Editable Brief tab.
          </p>
          <button
            type="button"
            className="btn-ghost btn-ghost--sm"
            onClick={onJumpToBrief}
          >
            Open Editable Brief
          </button>
        </div>
      ) : (
        <div className="checklist-items">
          {confirmedItems.map((item, idx) => (
            <motion.button
              key={item.id}
              type="button"
              className={`checklist-card${item.checked ? " checklist-card--done" : ""}`}
              onClick={() => onToggleItem(item.id)}
              aria-pressed={item.checked}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(idx * 0.035, 0.25) }}
            >
              <span
                className={`checkbox-3d${item.checked ? " checkbox-3d--checked" : ""}`}
                aria-hidden="true"
              >
                <svg width="15" height="15" viewBox="0 0 18 18" fill="none">
                  <motion.path
                    d="M4 9.5L7.6 13L14 5.5"
                    stroke="#FFFFFF"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    initial={false}
                    animate={{ pathLength: item.checked ? 1 : 0, opacity: item.checked ? 1 : 0 }}
                    transition={{ duration: 0.24, ease: "easeOut" }}
                  />
                </svg>
              </span>

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  className={`checklist-text${item.checked ? " checklist-text--done" : ""}`}
                >
                  {item.text}
                </div>

                <div className="checklist-meta">
                  <StatusIndicator variant={provenanceToVariant(item.provenance)} />
                  <span className="meta-chip">{BUCKET_META[item.bucket].label}</span>
                  {item.sourceQuote && (
                    <span className="meta-chip">
                      <Quote size={10} aria-hidden="true" />
                      &ldquo;{item.sourceQuote}&rdquo;
                    </span>
                  )}
                </div>
              </div>
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}
