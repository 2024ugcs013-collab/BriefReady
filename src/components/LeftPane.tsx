"use client";

import { useState } from "react";
import { AlertCircle, Eye, Lock, PencilLine, Sparkles, WifiOff } from "lucide-react";
import AuditButton from "@/components/AuditButton";
import SweepLineHighlighter from "@/components/SweepLineHighlighter";
import { VALIDATION_SCENARIOS } from "@/fixtures/scenarios";
import {
  MAX_INPUT_CHARS,
  type AuditRequestMode,
  type CompiledWorkspace,
} from "@/types/briefready";

interface LeftPaneProps {
  rawText: string;
  onChangeText: (text: string) => void;
  auditMode: AuditRequestMode;
  onChangeMode: (mode: AuditRequestMode) => void;
  privacyScrub: boolean;
  onTogglePrivacy: (enabled: boolean) => void;
  selectedScenarioId: string | null;
  onSelectScenario: (scenarioId: string) => void;
  workspace: CompiledWorkspace | null;
  isAuditing: boolean;
  error: string;
  focusedAuditId: string | null;
  onSelectAuditId: (auditId: string) => void;
  onRunAudit: () => Promise<boolean>;
  onJumpToMissing: () => void;
  forceEditTick: number;
}

export default function LeftPane({
  rawText,
  onChangeText,
  auditMode,
  onChangeMode,
  privacyScrub,
  onTogglePrivacy,
  selectedScenarioId,
  onSelectScenario,
  workspace,
  isAuditing,
  error,
  focusedAuditId,
  onSelectAuditId,
  onRunAudit,
  onJumpToMissing,
  forceEditTick,
}: LeftPaneProps) {
  const [editTickSeen, setEditTickSeen] = useState(forceEditTick);
  const [manualEditing, setManualEditing] = useState(!workspace);

  const isEditing =
    !workspace || manualEditing || editTickSeen !== forceEditTick;

  function enterEditMode() {
    setManualEditing(true);
    setEditTickSeen(forceEditTick);
  }

  function enterHighlightMode() {
    setManualEditing(false);
    setEditTickSeen(forceEditTick);
  }

  async function handleSubmit() {
    const ok = await onRunAudit();
    if (ok) {
      setManualEditing(false);
      setEditTickSeen(forceEditTick);
    }
  }

  return (
    <aside className="left-pane glass-panel" aria-label="Original Client Request">
      <div className="pane-header">
        <div>
          <span className="pane-kicker">Source of Truth</span>
          <h2>Original Client Request</h2>
        </div>

        {workspace && (
          <button
            type="button"
            className="btn-ghost btn-ghost--sm"
            onClick={isEditing ? enterHighlightMode : enterEditMode}
          >
            {isEditing ? (
              <>
                <Eye size={13} aria-hidden="true" />
                <span>Highlights</span>
              </>
            ) : (
              <>
                <PencilLine size={13} aria-hidden="true" />
                <span>Edit &amp; Re-audit</span>
              </>
            )}
          </button>
        )}
      </div>

      <div className="left-controls-row">
        <label className="sr-only" htmlFor="workbench-scenario-select">
          Load sample scenario
        </label>
        <select
          id="workbench-scenario-select"
          className="scenario-select"
          value={selectedScenarioId ?? ""}
          onChange={(e) => {
            if (e.target.value) {
              onSelectScenario(e.target.value);
              setManualEditing(true);
            }
          }}
        >
          <option value="" disabled>
            Load sample scenario…
          </option>
          {VALIDATION_SCENARIOS.map((sc) => (
            <option key={sc.id} value={sc.id}>
              {sc.title} ({sc.badge})
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`mode-pill${auditMode === "auto" ? " mode-pill--active" : ""}`}
          onClick={() => onChangeMode(auditMode === "auto" ? "offline_rules" : "auto")}
          title="Toggle between AI-assisted mode and offline deterministic rules"
        >
          {auditMode === "auto" ? (
            <>
              <Sparkles size={12} aria-hidden="true" /> Auto AI
            </>
          ) : (
            <>
              <WifiOff size={12} aria-hidden="true" /> Offline
            </>
          )}
        </button>

        <button
          type="button"
          className={`mode-pill${privacyScrub ? " mode-pill--active" : ""}`}
          onClick={() => onTogglePrivacy(!privacyScrub)}
          title="Scrub emails, phone numbers, and URLs locally before sending to the API"
          aria-pressed={privacyScrub}
        >
          <Lock size={12} aria-hidden="true" />
          PII Scrub
        </button>
      </div>

      {workspace && (
        <div className="legend-row" aria-label="Status indicator legend">
          <span className="legend-item">
            <span className="legend-dot legend-dot--confirmed" aria-hidden="true" />
            Confirmed ({workspace.readiness.confirmedCount})
          </span>
          <span className="legend-item">
            <span className="legend-dot legend-dot--unclear" aria-hidden="true" />
            Unclear ({workspace.readiness.unclearCount})
          </span>
          <span className="legend-item">
            <span className="legend-dot legend-dot--missing" aria-hidden="true" />
            Missing ({workspace.readiness.missingCount})
          </span>
        </div>
      )}

      {isEditing ? (
        <>
          <label className="sr-only" htmlFor="workbench-client-textarea">
            Client message
          </label>
          <textarea
            id="workbench-client-textarea"
            className="left-textarea"
            value={rawText}
            maxLength={MAX_INPUT_CHARS}
            onChange={(e) => onChangeText(e.target.value)}
            placeholder="Paste a client WhatsApp message, Slack thread, or email here..."
          />
        </>
      ) : (
        <div className="left-scroll-body" aria-label="Highlighted client statements">
          <SweepLineHighlighter
            text={workspace.submittedText}
            highlights={workspace.highlights}
            focusedAuditId={focusedAuditId}
            onSelectAuditId={onSelectAuditId}
          />
        </div>
      )}

      {workspace && !isEditing && workspace.readiness.missingCount > 0 && (
        <div className="missing-summary-strip">
          <span>
            {workspace.readiness.missingCount} missing scope detail
            {workspace.readiness.missingCount === 1 ? "" : "s"} not stated in the request
          </span>
          <button
            type="button"
            className="btn-ghost btn-ghost--sm"
            onClick={onJumpToMissing}
          >
            Inspect
          </button>
        </div>
      )}

      {error && (
        <p className="error-banner" role="alert">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}

      <div className="left-pane-footer">
        <div className="left-footer-meta">
          <span className="char-counter">
            {rawText.length.toLocaleString()} / {MAX_INPUT_CHARS.toLocaleString()} chars
          </span>
          {workspace && !isEditing && (
            <span className="char-counter">Click any highlight to sync</span>
          )}
        </div>
        <div className="left-action-row">
          <AuditButton
            type="button"
            size="sm"
            isLoading={isAuditing}
            loadingText="Auditing brief..."
            disabled={!rawText.trim()}
            onClick={() => void handleSubmit()}
            style={{ width: "100%" }}
          >
            {workspace ? "Re-audit Request" : "Audit Request"}
          </AuditButton>
        </div>
      </div>
    </aside>
  );
}
