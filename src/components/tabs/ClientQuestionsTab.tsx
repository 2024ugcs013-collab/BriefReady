"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  FileCode2,
  Mail,
  MessageSquare,
  RotateCcw,
  X,
} from "lucide-react";
import {
  BUCKET_META,
  type ClientQuestion,
  type CompiledWorkspace,
  type CopyFormatMode,
} from "@/types/briefready";
import {
  copyTextToClipboard,
  formatQuestionsByMode,
} from "@/utils/copyFormatters";

interface ClientQuestionsTabProps {
  questions: readonly ClientQuestion[];
  overflowQuestions: readonly ClientQuestion[];
  workspace: CompiledWorkspace;
  onResolveQuestion: (questionId: string, answer: string) => void;
  onReopenQuestion: (questionId: string) => void;
}

export default function ClientQuestionsTab({
  questions,
  overflowQuestions,
  workspace,
  onResolveQuestion,
  onReopenQuestion,
}: ClientQuestionsTabProps) {
  const [copiedMode, setCopiedMode] = useState<CopyFormatMode | null>(null);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [answerDraft, setAnswerDraft] = useState("");
  const [showOverflow, setShowOverflow] = useState(false);

  const openPrimaryCount = questions.filter((q) => !q.resolved).length;
  const openOverflowCount = overflowQuestions.filter((q) => !q.resolved).length;

  async function handleCopy(mode: CopyFormatMode) {
    const formatted = formatQuestionsByMode(mode, questions, workspace);
    const ok = await copyTextToClipboard(formatted);
    if (ok) {
      setCopiedMode(mode);
      window.setTimeout(() => {
        setCopiedMode((curr) => (curr === mode ? null : curr));
      }, 2200);
    }
  }

  function submitAnswer(questionId: string) {
    if (!answerDraft.trim()) return;
    onResolveQuestion(questionId, answerDraft.trim());
    setResolvingId(null);
    setAnswerDraft("");
  }

  function renderCard(q: ClientQuestion, index: number) {
    const isResolving = resolvingId === q.id;
    return (
      <motion.article
        key={q.id}
        layout
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, delay: Math.min(index * 0.035, 0.22) }}
        className={`question-card question-card--${q.priority.toLowerCase()}${q.resolved ? " question-card--resolved" : ""}`}
      >
        <div className="question-top">
          <div className="audit-card-badges">
            <span
              className={`priority-badge priority-badge--${q.priority.toLowerCase()}`}
            >
              {q.priority} · {q.priority === "P0" ? "Blocker" : "Clarify"}
            </span>
            <span className="meta-chip">{BUCKET_META[q.bucket].label}</span>
          </div>

          {q.resolved && (
            <span className="blocker-pill blocker-pill--ok">
              <Check size={11} aria-hidden="true" />
              Resolved
            </span>
          )}
        </div>

        <p className="question-text">{q.question}</p>

        {q.rationale && <p className="question-rationale">{q.rationale}</p>}

        {q.resolved && q.resolvedAnswer && (
          <div className="question-answer-box">
            <strong>Client answer:</strong> {q.resolvedAnswer}
          </div>
        )}

        {isResolving ? (
          <div className="inline-editor">
            <label className="sr-only" htmlFor={`answer-${q.id}`}>
              Client answer
            </label>
            <input
              id={`answer-${q.id}`}
              type="text"
              className="inline-input"
              value={answerDraft}
              onChange={(e) => setAnswerDraft(e.target.value)}
              placeholder="Paste the client's confirmed answer..."
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submitAnswer(q.id);
                } else if (e.key === "Escape") {
                  setResolvingId(null);
                }
              }}
            />
            <div className="inline-editor-actions">
              <button
                type="button"
                className="btn-audit btn-audit--sm"
                onClick={() => submitAnswer(q.id)}
                disabled={!answerDraft.trim()}
              >
                <Check size={14} aria-hidden="true" />
                <span>Mark Resolved</span>
              </button>
              <button
                type="button"
                className="btn-ghost btn-ghost--sm"
                onClick={() => setResolvingId(null)}
              >
                <X size={14} aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="audit-card-actions">
            {!q.resolved ? (
              <button
                type="button"
                className="btn-ghost btn-ghost--sm"
                onClick={() => {
                  setResolvingId(q.id);
                  setAnswerDraft("");
                }}
              >
                <Check size={13} aria-hidden="true" />
                <span>Log Client Answer</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn-ghost btn-ghost--sm"
                onClick={() => onReopenQuestion(q.id)}
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Reopen</span>
              </button>
            )}
          </div>
        )}
      </motion.article>
    );
  }

  return (
    <div>
      <div className="copy-toolbar glass-card">
        <div>
          <strong style={{ fontFamily: "var(--font-heading)", fontSize: 15 }}>
            Send Questions to Client
          </strong>
          <div className="char-counter" style={{ marginTop: 3 }}>
            {openPrimaryCount} open primary question{openPrimaryCount === 1 ? "" : "s"}
            {openOverflowCount > 0 ? ` (+${openOverflowCount} additional)` : ""} ready to export
          </div>
        </div>

        <div className="copy-toolbar-buttons">
          <button
            type="button"
            className={`copy-btn${copiedMode === "whatsapp_slack" ? " copy-btn--copied" : ""}`}
            onClick={() => void handleCopy("whatsapp_slack")}
          >
            {copiedMode === "whatsapp_slack" ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <MessageSquare size={14} aria-hidden="true" />
            )}
            <span>
              {copiedMode === "whatsapp_slack" ? "Copied!" : "WhatsApp / Slack"}
            </span>
          </button>

          <button
            type="button"
            className={`copy-btn${copiedMode === "email" ? " copy-btn--copied" : ""}`}
            onClick={() => void handleCopy("email")}
          >
            {copiedMode === "email" ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Mail size={14} aria-hidden="true" />
            )}
            <span>{copiedMode === "email" ? "Copied!" : "Email"}</span>
          </button>

          <button
            type="button"
            className={`copy-btn${copiedMode === "markdown" ? " copy-btn--copied" : ""}`}
            onClick={() => void handleCopy("markdown")}
          >
            {copiedMode === "markdown" ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <FileCode2 size={14} aria-hidden="true" />
            )}
            <span>{copiedMode === "markdown" ? "Copied!" : "Markdown"}</span>
          </button>
        </div>
      </div>

      {questions.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">
            <MessageSquare size={24} aria-hidden="true" />
          </div>
          <h3>No open clarification questions</h3>
          <p>
            Every required scope pillar has been addressed. You are ready to finalize the
            brief and share it with your client.
          </p>
        </div>
      ) : (
        <div className="questions-list">
          {questions.map((q, idx) => renderCard(q, idx))}
        </div>
      )}

      {overflowQuestions.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <button
            type="button"
            className="btn-ghost"
            style={{ width: "100%" }}
            onClick={() => setShowOverflow((prev) => !prev)}
            aria-expanded={showOverflow}
          >
            <span>
              {showOverflow ? "Hide" : "Show"} {overflowQuestions.length} additional
              secondary question{overflowQuestions.length === 1 ? "" : "s"}
            </span>
            <ChevronDown
              size={15}
              style={{
                transform: showOverflow ? "rotate(180deg)" : "rotate(0deg)",
                transition: "transform 180ms ease",
              }}
              aria-hidden="true"
            />
          </button>

          {showOverflow && (
            <div className="questions-list" style={{ marginTop: 14 }}>
              {overflowQuestions.map((q, idx) => renderCard(q, idx))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
