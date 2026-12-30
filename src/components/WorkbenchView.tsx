"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  FileSearch,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "lucide-react";
import LeftPane from "@/components/LeftPane";
import RightPane from "@/components/RightPane";
import TopBar from "@/components/TopBar";
import type { UseWorkspaceState } from "@/hooks/useWorkspace";

interface WorkbenchViewProps {
  ws: UseWorkspaceState;
}

export default function WorkbenchView({ ws }: WorkbenchViewProps) {
  const [forceEditTick, setForceEditTick] = useState(0);

  return (
    <motion.div
      className="workbench-shell"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28 }}
    >
      <TopBar
        auditResponse={ws.auditResponse}
        workspace={ws.workspace}
        scrubCount={ws.lastScrubCount}
        onBackHome={ws.resetToLanding}
        onResetDraft={() => setForceEditTick((t) => t + 1)}
        onClearWorkspace={ws.clearWorkspace}
      />

      {ws.auditResponse?.transparency.executionMode === "fallback" && (
        <div className="status-banner" role="status">
          <div className="status-banner-inner status-banner-inner--fallback">
            <ShieldAlert size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              <strong>Deterministic Fallback Mode:</strong> AI audit was temporarily
              unavailable; displaying verified rule-based results with zero
              ungrounded assumptions.
              {ws.auditResponse.transparency.fallbackReason
                ? ` (${ws.auditResponse.transparency.fallbackReason})`
                : ""}
            </span>
          </div>
        </div>
      )}

      {ws.auditResponse?.transparency.executionMode === "offline_rules" && (
        <div className="status-banner" role="status">
          <div className="status-banner-inner status-banner-inner--offline">
            <WifiOff size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
            <span>
              <strong>Offline Local-Only Rule Mode:</strong> Audit ran deterministically
              with zero external AI calls. Switch to <em>Auto AI</em> in the left panel
              for live Gemini extraction.
            </span>
          </div>
        </div>
      )}

      {ws.auditResponse &&
        ws.auditResponse.transparency.hallucinationsBlocked > 0 && (
          <div className="status-banner" role="status">
            <div className="status-banner-inner status-banner-inner--guardrail">
              <ShieldCheck size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>
                <strong>Quote Verifier Guardrail:</strong> Intercepted and blocked{" "}
                {ws.auditResponse.transparency.hallucinationsBlocked} ungrounded AI
                claim
                {ws.auditResponse.transparency.hallucinationsBlocked === 1 ? "" : "s"}{" "}
                not backed by the original client request.
              </span>
            </div>
          </div>
        )}

      {ws.auditResponse?.diff && (
        <div className="diff-banner">
          <div className="diff-banner-inner">
            <span>
              <Sparkles
                size={14}
                style={{ display: "inline", marginRight: 7, verticalAlign: -2 }}
                aria-hidden="true"
              />
              <strong>Re-audit Complete:</strong>{" "}
              {ws.auditResponse.diff.newlyConfirmedCount} newly confirmed quote
              {ws.auditResponse.diff.newlyConfirmedCount === 1 ? "" : "s"} ·{" "}
              {ws.auditResponse.diff.remainingBlockerCount} blocker
              {ws.auditResponse.diff.remainingBlockerCount === 1 ? "" : "s"} remaining
            </span>
          </div>
        </div>
      )}

      <main className="workbench-grid">
        <LeftPane
          rawText={ws.rawText}
          onChangeText={ws.setRawText}
          auditMode={ws.auditMode}
          onChangeMode={ws.setAuditMode}
          privacyScrub={ws.privacyScrub}
          onTogglePrivacy={ws.setPrivacyScrub}
          selectedScenarioId={ws.selectedScenarioId}
          onSelectScenario={ws.loadScenario}
          workspace={ws.workspace}
          isAuditing={ws.isAuditing}
          error={ws.error}
          focusedAuditId={ws.focusedAuditId}
          onSelectAuditId={(auditId) => ws.focusAuditItem(auditId, true)}
          onRunAudit={() => ws.runAudit(undefined, true)}
          onJumpToMissing={() => {
            ws.setActiveTab("audit");
            ws.setAuditFilter("missing");
          }}
          forceEditTick={forceEditTick}
        />

        {ws.workspace ? (
          <RightPane
            workspace={ws.workspace}
            activeTab={ws.activeTab}
            onChangeTab={ws.setActiveTab}
            auditFilter={ws.auditFilter}
            onChangeFilter={ws.setAuditFilter}
            focusedAuditId={ws.focusedAuditId}
            onFocusAuditId={(id) => ws.focusAuditItem(id, false)}
            onResolveCard={ws.resolveAuditCard}
            onOverrideCardStatus={ws.overrideAuditCardStatus}
            onEditBriefSlot={ws.editBriefSlot}
            onPromoteBriefSlot={ws.promoteBriefSlot}
            onToggleChecklistItem={ws.toggleChecklistItem}
            onResolveQuestion={ws.resolveQuestion}
            onReopenQuestion={ws.reopenQuestion}
          />
        ) : (
          <section className="right-pane">
            <div className="empty-state glass-card" style={{ padding: "76px 32px" }}>
              <div className="empty-state-icon">
                <FileSearch size={26} aria-hidden="true" />
              </div>
              <h3>Ready to audit your client brief</h3>
              <p>
                Paste a client message on the left or pick a sample scenario, then click{" "}
                <strong>Audit Request</strong> to populate all four workspace tabs.
              </p>
              <button
                type="button"
                className="btn-audit btn-audit--sm"
                onClick={() => void ws.runAudit(undefined, true)}
                disabled={ws.isAuditing || !ws.rawText.trim()}
              >
                <span>{ws.isAuditing ? "Auditing..." : "Audit Request"}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </div>
          </section>
        )}
      </main>
    </motion.div>
  );
}
