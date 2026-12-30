"use client";

import { ArrowLeft, Check, RotateCcw } from "lucide-react";
import AuditTransparencyPill from "@/components/AuditTransparencyPill";
import ReadinessMeter from "@/components/ReadinessMeter";
import type { AuditResponse, CompiledWorkspace } from "@/types/briefready";

interface TopBarProps {
  auditResponse: AuditResponse | null;
  workspace: CompiledWorkspace | null;
  scrubCount: number;
  onBackHome: () => void;
  onResetDraft: () => void;
}

export default function TopBar({
  auditResponse,
  workspace,
  scrubCount,
  onBackHome,
  onResetDraft,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <button
            type="button"
            className="brand"
            onClick={onBackHome}
            aria-label="Return to BriefReady home"
          >
            <span className="brand-mark">
              <Check size={17} strokeWidth={3} />
            </span>
            <span>
              brief<span className="brand-accent">ready</span>
            </span>
          </button>

          <span className="topbar-divider" aria-hidden="true" />

          <button type="button" className="topbar-back" onClick={onBackHome}>
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Landing</span>
          </button>
        </div>

        <div className="topbar-center">
          {auditResponse && (
            <AuditTransparencyPill
              transparency={auditResponse.transparency}
              playbook={auditResponse.playbook}
              scrubCount={scrubCount}
            />
          )}
        </div>

        <div className="topbar-right">
          {workspace && <ReadinessMeter readiness={workspace.readiness} />}

          <button
            type="button"
            className="btn-ghost btn-ghost--sm"
            onClick={onResetDraft}
            title="Switch to edit mode in the left panel"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Edit Brief</span>
          </button>
        </div>
      </div>
    </header>
  );
}
