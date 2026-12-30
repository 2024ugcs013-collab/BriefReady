"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Check,
  Edit3,
  Quote,
  ShieldCheck,
  X,
} from "lucide-react";
import StatusIndicator, {
  provenanceToVariant,
} from "@/components/StatusIndicator";
import {
  DEFAULT_UNRESOLVED_LABEL,
  type BriefSection,
  type BriefSlot,
} from "@/types/briefready";

interface EditableBriefTabProps {
  sections: readonly BriefSection[];
  onEditSlot: (slotId: string, value: string) => void;
  onPromoteSlot: (slotId: string, value: string) => void;
  onFocusQuote: (auditId: string) => void;
}

export default function EditableBriefTab({
  sections,
  onEditSlot,
  onPromoteSlot,
  onFocusQuote,
}: EditableBriefTabProps) {
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [mode, setMode] = useState<"edit" | "promote">("edit");
  const [draftValue, setDraftValue] = useState("");

  function openEditor(slot: BriefSlot, action: "edit" | "promote") {
    setEditingSlotId(slot.id);
    setMode(action);
    setDraftValue(
      slot.provenance === "to_be_confirmed" ? "" : slot.value,
    );
  }

  function saveEditor(slotId: string) {
    if (mode === "promote") {
      if (!draftValue.trim()) return;
      onPromoteSlot(slotId, draftValue.trim());
    } else {
      onEditSlot(slotId, draftValue);
    }
    setEditingSlotId(null);
    setDraftValue("");
  }

  return (
    <div>
      <div className="brief-guardrail-banner">
        <ShieldCheck size={18} aria-hidden="true" />
        <span>
          <strong>Anti-Hallucination Rule:</strong> Unconfirmed items remain labeled{" "}
          <em>&ldquo;{DEFAULT_UNRESOLVED_LABEL}&rdquo;</em> until verified by a client
          quote or explicitly promoted by you.
        </span>
      </div>

      <div className="brief-sections-grid">
        {sections.map((section, idx) => {
          const confirmedInSection = section.slots.filter(
            (s) => s.provenance !== "to_be_confirmed",
          ).length;

          return (
            <motion.section
              key={section.bucket}
              className="brief-section-card glass-card"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: idx * 0.04 }}
            >
              <div className="brief-section-head">
                <div>
                  <h3>
                    {idx + 1}. {section.label}
                  </h3>
                  <p>{section.description}</p>
                </div>
                <span className="meta-chip">
                  {confirmedInSection}/{section.slots.length} confirmed
                </span>
              </div>

              <div className="brief-slots-list">
                {section.slots.map((slot) => {
                  const isTbc = slot.provenance === "to_be_confirmed";
                  const isEditing = editingSlotId === slot.id;

                  return (
                    <div
                      key={slot.id}
                      className={`brief-slot${isTbc ? " brief-slot--tbc" : " brief-slot--confirmed"}`}
                    >
                      <div className="brief-slot-top">
                        <span className="brief-slot-label">{slot.label}</span>
                        <StatusIndicator variant={provenanceToVariant(slot.provenance)} />
                      </div>

                      {isEditing ? (
                        <div className="inline-editor">
                          <label className="sr-only" htmlFor={`slot-input-${slot.id}`}>
                            {mode === "promote"
                              ? `Confirm value for ${slot.label}`
                              : `Edit ${slot.label}`}
                          </label>
                          <input
                            id={`slot-input-${slot.id}`}
                            type="text"
                            className="inline-input"
                            value={draftValue}
                            onChange={(e) => setDraftValue(e.target.value)}
                            placeholder={
                              mode === "promote"
                                ? "Enter the confirmed client requirement to promote..."
                                : `Enter details (leave blank for "${DEFAULT_UNRESOLVED_LABEL}")`
                            }
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                saveEditor(slot.id);
                              } else if (e.key === "Escape") {
                                setEditingSlotId(null);
                              }
                            }}
                          />
                          <div className="inline-editor-actions">
                            <button
                              type="button"
                              className="btn-audit btn-audit--sm"
                              onClick={() => saveEditor(slot.id)}
                              disabled={mode === "promote" && !draftValue.trim()}
                            >
                              <Check size={14} aria-hidden="true" />
                              <span>
                                {mode === "promote" ? "Promote to Confirmed" : "Save"}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-ghost--sm"
                              onClick={() => setEditingSlotId(null)}
                            >
                              <X size={14} aria-hidden="true" />
                              <span>Cancel</span>
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div
                            className={`brief-slot-value${isTbc ? " brief-slot-value--tbc" : ""}`}
                          >
                            {slot.value}
                          </div>

                          {slot.sourceQuote && (
                            <button
                              type="button"
                              className="brief-slot-quote"
                              onClick={() => {
                                if (slot.linkedAuditId) {
                                  onFocusQuote(slot.linkedAuditId);
                                }
                              }}
                              title="View this quote in Scope Audit"
                            >
                              <Quote
                                size={11}
                                style={{ display: "inline", marginRight: 6 }}
                                aria-hidden="true"
                              />
                              &ldquo;{slot.sourceQuote}&rdquo;
                            </button>
                          )}

                          <div className="brief-slot-actions">
                            <button
                              type="button"
                              className="btn-ghost btn-ghost--sm"
                              onClick={() => openEditor(slot, "edit")}
                            >
                              <Edit3 size={12} aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                            {isTbc && (
                              <button
                                type="button"
                                className="btn-ghost btn-ghost--sm"
                                onClick={() => openEditor(slot, "promote")}
                              >
                                <ArrowUpRight size={13} aria-hidden="true" />
                                <span>Resolve &amp; Promote</span>
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </motion.section>
          );
        })}
      </div>
    </div>
  );
}
