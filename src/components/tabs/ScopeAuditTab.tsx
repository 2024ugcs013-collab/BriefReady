"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Check,
  Edit3,
  Quote,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import StatusIndicator from "@/components/StatusIndicator";
import {
  BUCKET_META,
  type AuditCardStatus,
  type ScopeAuditCard,
  type ScopeAuditFilter,
} from "@/types/briefready";

interface ScopeAuditTabProps {
  auditCards: readonly ScopeAuditCard[];
  filter: ScopeAuditFilter;
  onChangeFilter: (filter: ScopeAuditFilter) => void;
  focusedAuditId: string | null;
  onFocusAuditId: (auditId: string | null) => void;
  onResolveCard: (cardId: string, text: string, markDeliverable?: boolean) => void;
  onOverrideStatus: (cardId: string, status: AuditCardStatus) => void;
}

const FILTERS: Array<{ id: ScopeAuditFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "confirmed", label: "Confirmed" },
  { id: "unclear", label: "Unclear" },
  { id: "missing", label: "Missing" },
];

export default function ScopeAuditTab({
  auditCards,
  filter,
  onChangeFilter,
  focusedAuditId,
  onFocusAuditId,
  onResolveCard,
  onOverrideStatus,
}: ScopeAuditTabProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftText, setDraftText] = useState("");
  const [markDeliverable, setMarkDeliverable] = useState(false);

  const counts: Record<ScopeAuditFilter, number> = {
    all: auditCards.length,
    confirmed: auditCards.filter((c) => c.status === "confirmed").length,
    unclear: auditCards.filter((c) => c.status === "unclear").length,
    missing: auditCards.filter((c) => c.status === "missing").length,
  };

  const visibleCards =
    filter === "all"
      ? auditCards
      : auditCards.filter((card) => card.status === filter);

  function startResolve(card: ScopeAuditCard) {
    setEditingId(card.id);
    setDraftText(card.resolvedText ?? (card.status === "confirmed" ? card.title : ""));
    setMarkDeliverable(card.bucket === "deliverables_pages" || Boolean(card.isDeliverable));
  }

  function submitResolve(cardId: string) {
    if (!draftText.trim()) return;
    onResolveCard(cardId, draftText.trim(), markDeliverable);
    setEditingId(null);
    setDraftText("");
  }

  return (
    <div>
      <div className="filter-bar">
        <div className="filter-pills" role="group" aria-label="Filter scope audit items">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter-pill${filter === f.id ? " filter-pill--active" : ""}`}
              onClick={() => onChangeFilter(f.id)}
              aria-pressed={filter === f.id}
            >
              <span>{f.label}</span>
              <span className="filter-count">{counts[f.id]}</span>
            </button>
          ))}
        </div>

        <span className="char-counter">
          Showing {visibleCards.length} of {auditCards.length} findings
        </span>
      </div>

      {visibleCards.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <ShieldCheck size={24} aria-hidden="true" />
          </div>
          <h3>No {filter === "all" ? "" : `${filter} `}items found</h3>
          <p>
            {filter === "all"
              ? "Run an audit on a client brief to inspect confirmed quotes, ambiguous language, and missing scope details."
              : `There are currently zero findings classified as "${filter}". Switch filters to inspect the rest of the audit.`}
          </p>
          {filter !== "all" && (
            <button
              type="button"
              className="btn-ghost btn-ghost--sm"
              onClick={() => onChangeFilter("all")}
            >
              Show all findings
            </button>
          )}
        </div>
      ) : (
        <div className="audit-cards-grid">
          {visibleCards.map((card, index) => {
            const isFocused = focusedAuditId === card.id;
            const isEditing = editingId === card.id;
            const statusVariant =
              card.status === "confirmed" && card.provenance === "confirmed_edited"
                ? "edited"
                : card.status;

            return (
              <motion.article
                key={card.id}
                layout
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(index * 0.03, 0.24) }}
                className={`audit-card audit-card--${card.status}${isFocused ? " audit-card--focused" : ""}`}
              >
                <div className="audit-card-top">
                  <div className="audit-card-badges">
                    <StatusIndicator variant={statusVariant} />
                    <span className="meta-chip">{BUCKET_META[card.bucket].label}</span>
                    {card.isContradiction && (
                      <span className="meta-chip meta-chip--contradiction">
                        <AlertTriangle size={11} aria-hidden="true" />
                        Contradiction
                      </span>
                    )}
                    {card.verificationStatus && (
                      <span className="meta-chip meta-chip--verify">
                        {card.verificationStatus === "verified_exact"
                          ? "Exact Quote"
                          : "Normalized Quote"}
                      </span>
                    )}
                  </div>
                </div>

                <h3 className="audit-card-title">{card.title}</h3>

                {card.quote && (
                  <button
                    type="button"
                    className="audit-quote-btn"
                    onClick={() =>
                      onFocusAuditId(focusedAuditId === card.id ? null : card.id)
                    }
                    title="Highlight this quote in the Original Client Request panel"
                  >
                    <Quote size={14} style={{ flexShrink: 0, marginTop: 2, color: "#5b6ef0" }} aria-hidden="true" />
                    <span>&ldquo;{card.quote}&rdquo;</span>
                  </button>
                )}

                {card.riskReason && (
                  <p className="audit-risk">{card.riskReason}</p>
                )}

                {isEditing ? (
                  <div className="inline-editor">
                    <label className="sr-only" htmlFor={`resolve-${card.id}`}>
                      Enter confirmed client requirement
                    </label>
                    <input
                      id={`resolve-${card.id}`}
                      type="text"
                      className="inline-input"
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      placeholder="Enter the confirmed requirement agreed with the client..."
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          submitResolve(card.id);
                        } else if (e.key === "Escape") {
                          setEditingId(null);
                        }
                      }}
                    />
                    <label className="inline-check">
                      <input
                        type="checkbox"
                        checked={markDeliverable}
                        onChange={(e) => setMarkDeliverable(e.target.checked)}
                      />
                      Include as a confirmed deliverable in the checklist
                    </label>
                    <div className="inline-editor-actions">
                      <button
                        type="button"
                        className="btn-audit btn-audit--sm"
                        onClick={() => submitResolve(card.id)}
                        disabled={!draftText.trim()}
                      >
                        <Check size={14} aria-hidden="true" />
                        <span>Save Confirmation</span>
                      </button>
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--sm"
                        onClick={() => setEditingId(null)}
                      >
                        <X size={14} aria-hidden="true" />
                        <span>Cancel</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="audit-card-actions">
                    {card.status !== "confirmed" ? (
                      <button
                        type="button"
                        className="btn-ghost btn-ghost--sm"
                        onClick={() => startResolve(card)}
                      >
                        <Check size={13} aria-hidden="true" />
                        <span>Resolve / Confirm</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn-ghost btn-ghost--sm"
                          onClick={() => startResolve(card)}
                        >
                          <Edit3 size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-ghost--sm"
                          onClick={() =>
                            onOverrideStatus(
                              card.id,
                              card.quote ? "unclear" : "missing",
                            )
                          }
                        >
                          <RotateCcw size={13} aria-hidden="true" />
                          <span>Mark {card.quote ? "Unclear" : "Missing"}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
