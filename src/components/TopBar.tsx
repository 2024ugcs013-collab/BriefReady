"use client";

import { useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ClipboardCopy,
  FileText,
  RotateCcw,
  Trash2,
} from "lucide-react";
import AuditTransparencyPill from "@/components/AuditTransparencyPill";
import ReadinessMeter from "@/components/ReadinessMeter";
import type { AuditResponse, CompiledWorkspace } from "@/types/briefready";
import {
  copyTextToClipboard,
  formatFullBrief,
  type FullBriefFormat,
} from "@/utils/copyFormatters";

interface TopBarProps {
  auditResponse: AuditResponse | null;
  workspace: CompiledWorkspace | null;
  scrubCount: number;
  onBackHome: () => void;
  onResetDraft: () => void;
  onClearWorkspace: () => void;
}

export default function TopBar({
  auditResponse,
  workspace,
  scrubCount,
  onBackHome,
  onResetDraft,
  onClearWorkspace,
}: TopBarProps) {
  const [copyMenuOpen, setCopyMenuOpen] = useState(false);
  const [copiedFormat, setCopiedFormat] = useState<FullBriefFormat | null>(null);

  async function handleCopyFullBrief(format: FullBriefFormat) {
    if (!workspace) return;
    const text = formatFullBrief(workspace, format);
    const ok = await copyTextToClipboard(text);
    setCopyMenuOpen(false);
    if (ok) {
      setCopiedFormat(format);
      window.setTimeout(() => {
        setCopiedFormat((curr) => (curr === format ? null : curr));
      }, 2200);
    }
  }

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

          {workspace && (
            <div className="copy-brief-wrap">
              <button
                type="button"
                className="btn-audit btn-audit--sm"
                onClick={() => setCopyMenuOpen((prev) => !prev)}
                aria-expanded={copyMenuOpen}
                aria-haspopup="menu"
              >
                {copiedFormat ? (
                  <Check size={13} aria-hidden="true" />
                ) : (
                  <ClipboardCopy size={13} aria-hidden="true" />
                )}
                <span>
                  {copiedFormat
                    ? `Copied ${copiedFormat === "markdown" ? "MD" : "Text"}!`
                    : "Copy Full Brief"}
                </span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>

              {copyMenuOpen && (
                <div className="copy-brief-menu" role="menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="copy-brief-item"
                    onClick={() => void handleCopyFullBrief("markdown")}
                  >
                    <FileText size={13} aria-hidden="true" />
                    <span>Markdown (.md)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="copy-brief-item"
                    onClick={() => void handleCopyFullBrief("plain")}
                  >
                    <ClipboardCopy size={13} aria-hidden="true" />
                    <span>Plain Text</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="btn-ghost btn-ghost--sm"
            onClick={onResetDraft}
            title="Switch to edit mode in the left panel"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Edit Brief</span>
          </button>

          <button
            type="button"
            className="btn-ghost btn-ghost--sm"
            onClick={onClearWorkspace}
            title="Clear saved local workspace and start fresh"
          >
            <Trash2 size={13} aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>
    </header>
  );
}
