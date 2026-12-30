"use client";

import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Check,
  FileCheck2,
  Lock,
  MessageCircleQuestion,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from "lucide-react";
import AmbientBackground from "@/components/AmbientBackground";
import AuditButton from "@/components/AuditButton";
import HeroScene3D from "@/components/HeroScene3D";
import WorkbenchView from "@/components/WorkbenchView";
import { VALIDATION_SCENARIOS } from "@/fixtures/scenarios";
import { useWorkspace } from "@/hooks/useWorkspace";
import { MAX_INPUT_CHARS } from "@/types/briefready";

const LESSONS = [
  {
    title: "Drop in the messy brief",
    description:
      "Paste a WhatsApp chat, Slack thread, or email. No formatting needed — BriefReady preserves every original client quote.",
    speech: "Drop the real message in. I keep the client's exact words intact.",
    icon: MessageCircleQuestion,
  },
  {
    title: "Expose ambiguity & traps",
    description:
      "Deterministic verification separates confirmed quotes from vague adjectives, missing dates, and contradictory statements.",
    speech: "“Make it premium” is a guess waiting to happen. I flag it immediately.",
    icon: ScanSearch,
  },
  {
    title: "Launch a grounded plan",
    description:
      "Open a 4-tab workbench with a quote-backed scope audit, editable 6-part brief, confirmed deliverables, and copy-ready questions.",
    speech: "Zero hallucinations dressed up as facts. Ready to send to your client.",
    icon: FileCheck2,
  },
];

export default function BriefReadyLanding() {
  const ws = useWorkspace();
  const [activeLesson, setActiveLesson] = useState(0);

  async function handleLauncherSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await ws.runAudit(undefined, true);
  }

  return (
    <>
      <AmbientBackground />
      <div className="app-shell">
        {ws.viewMode === "workbench" ? (
          <WorkbenchView ws={ws} />
        ) : (
          <main>
            <header className="site-header" id="home">
              <div className="site-header-inner">
                <a className="brand" href="#home" aria-label="BriefReady home">
                  <span className="brand-mark">
                    <Check size={18} strokeWidth={3} />
                  </span>
                  <span>
                    brief<span className="brand-accent">ready</span>
                  </span>
                </a>

                <nav className="site-nav" aria-label="Main navigation">
                  <a href="#how-it-works">How it works</a>
                  <a href="#why-briefready">Why BriefReady</a>
                  <a href="#start-audit">Live Auditor</a>
                </nav>

                <div className="header-actions">
                  {ws.workspace && (
                    <button
                      type="button"
                      className="btn-ghost btn-ghost--sm"
                      onClick={() => ws.setViewMode("workbench")}
                    >
                      Open Workbench
                    </button>
                  )}
                  <a className="btn-audit btn-audit--sm" href="#start-audit">
                    <span>Start Your Audit</span>
                    <ArrowRight size={14} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </header>

            <section className="hero-section">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className="hero-eyebrow">
                  <span className="hero-eyebrow-dot" aria-hidden="true" />
                  Anti-Hallucination Scope Auditor
                </div>

                <h1 className="hero-title">
                  Turn Unclear Briefs Into{" "}
                  <span className="gradient-text">Clear Project Plans.</span>
                </h1>

                <p className="hero-subtitle">
                  BriefReady audits messy client messages with quote-grounded AI and
                  deterministic guardrails—separating verified facts from vague wording,
                  exposing missing scope, and generating sharp questions before you commit.
                </p>

                <div className="hero-cta-row">
                  <a className="btn-audit" href="#start-audit">
                    <Sparkles size={17} aria-hidden="true" />
                    <span>Start Your Audit</span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </a>
                  <a className="btn-ghost" href="#how-it-works">
                    <span>How it works</span>
                    <ArrowDown size={15} aria-hidden="true" />
                  </a>
                </div>

                <div className="hero-proof-row">
                  <span className="hero-proof-item">
                    <ShieldCheck size={15} aria-hidden="true" />
                    Every claim tied to verbatim client quotes
                  </span>
                  <span className="hero-proof-item">
                    <ShieldCheck size={15} aria-hidden="true" />
                    Zero assumed deliverables
                  </span>
                  <span className="hero-proof-item">
                    <WifiOff size={15} aria-hidden="true" />
                    Offline rules mode included
                  </span>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
              >
                <HeroScene3D
                  speech={
                    LESSONS[activeLesson]?.speech ??
                    "Let's turn that messy brief into a verified plan."
                  }
                />
              </motion.div>
            </section>

            <div className="trust-strip-wrap" id="why-briefready">
              <div className="trust-strip">
                <div className="trust-item">
                  <ShieldCheck size={19} aria-hidden="true" />
                  <span>Quote-grounded verification</span>
                </div>
                <div className="trust-item">
                  <ScanSearch size={19} aria-hidden="true" />
                  <span>IEEE-29148 ambiguity detection</span>
                </div>
                <div className="trust-item">
                  <FileCheck2 size={19} aria-hidden="true" />
                  <span>Zero-assumption deliverables checklist</span>
                </div>
                <div className="trust-item">
                  <MessageCircleQuestion size={19} aria-hidden="true" />
                  <span>P0 / P1 client clarification export</span>
                </div>
              </div>
            </div>

            <section className="section-container" id="how-it-works">
              <div className="section-heading">
                <div>
                  <div className="hero-eyebrow">
                    <span className="hero-eyebrow-dot" aria-hidden="true" />
                    Three-Step Audit Pipeline
                  </div>
                  <h2>
                    From &ldquo;what do they mean?&rdquo;
                    <br />
                    to &ldquo;here&apos;s the verified plan.&rdquo;
                  </h2>
                </div>
                <p>
                  Select a stage to preview how Briefy audits every client brief without
                  inventing requirements.
                </p>
              </div>

              <div className="workflow-grid">
                {LESSONS.map((lesson, idx) => {
                  const Icon = lesson.icon;
                  const active = activeLesson === idx;
                  return (
                    <button
                      key={lesson.title}
                      type="button"
                      className={`workflow-card${active ? " workflow-card--active" : ""}`}
                      onClick={() => setActiveLesson(idx)}
                      aria-pressed={active}
                    >
                      <span className="workflow-topline">
                        <span className="workflow-step">0{idx + 1}</span>
                        <span className="workflow-icon">
                          <Icon size={20} aria-hidden="true" />
                        </span>
                      </span>
                      <span className="workflow-title">{lesson.title}</span>
                      <span className="workflow-desc">{lesson.description}</span>
                      <span className="workflow-link">
                        {active ? "Briefy is explaining this" : "Preview stage"}
                        <ArrowRight size={14} aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="section-container" id="start-audit">
              <div className="launcher-grid">
                <div className="launcher-intro">
                  <div className="hero-eyebrow">
                    <span className="hero-eyebrow-dot" aria-hidden="true" />
                    Live Scope Auditor
                  </div>
                  <h2>
                    Audit a brief &amp; open your{" "}
                    <span className="gradient-text">4-Tab Workbench.</span>
                  </h2>
                  <p>
                    Pick one of the built-in validation scenarios or paste your own client
                    request. Every audit calls the real <code>/api/audit</code> pipeline
                    and opens the split-screen workspace.
                  </p>

                  <div className="scenario-list" aria-label="Sample client brief scenarios">
                    {VALIDATION_SCENARIOS.map((sc) => {
                      const active = ws.selectedScenarioId === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          className={`scenario-chip${active ? " scenario-chip--active" : ""}`}
                          onClick={() => ws.loadScenario(sc.id)}
                          aria-pressed={active}
                        >
                          <span className="scenario-chip-top">
                            <strong>{sc.title}</strong>
                            <span className="scenario-chip-badge">{sc.badge}</span>
                          </span>
                          <small>{sc.description}</small>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="launcher-card glass-card">
                  <div className="launcher-card-head">
                    <div>
                      <span className="launcher-kicker">Client Request Input</span>
                      <h3>Paste a message to audit</h3>
                    </div>

                    <button
                      type="button"
                      className="btn-ghost btn-ghost--sm"
                      onClick={ws.openEmptyWorkbench}
                    >
                      Open Empty Workbench
                    </button>
                  </div>

                  <div className="mode-toggle-row" role="group" aria-label="Audit options">
                    <button
                      type="button"
                      className={`mode-pill${ws.auditMode === "auto" ? " mode-pill--active" : ""}`}
                      onClick={() => ws.setAuditMode("auto")}
                      aria-pressed={ws.auditMode === "auto"}
                    >
                      <Sparkles size={13} aria-hidden="true" />
                      Auto (AI + Fallback)
                    </button>
                    <button
                      type="button"
                      className={`mode-pill${ws.auditMode === "offline_rules" ? " mode-pill--active" : ""}`}
                      onClick={() => ws.setAuditMode("offline_rules")}
                      aria-pressed={ws.auditMode === "offline_rules"}
                    >
                      <WifiOff size={13} aria-hidden="true" />
                      Offline Rules Mode
                    </button>
                    <button
                      type="button"
                      className={`mode-pill${ws.privacyScrub ? " mode-pill--active" : ""}`}
                      onClick={() => ws.setPrivacyScrub(!ws.privacyScrub)}
                      aria-pressed={ws.privacyScrub}
                      title="Masks emails, phone numbers, and URLs locally before sending"
                    >
                      <Lock size={13} aria-hidden="true" />
                      Scrub PII Locally
                    </button>
                  </div>

                  <form onSubmit={handleLauncherSubmit}>
                    <label className="sr-only" htmlFor="landing-brief-input">
                      Client brief message
                    </label>
                    <textarea
                      id="landing-brief-input"
                      className="brief-textarea"
                      value={ws.rawText}
                      maxLength={MAX_INPUT_CHARS}
                      onChange={(e) => ws.setRawText(e.target.value)}
                      placeholder="Paste a client WhatsApp message, Slack thread, or email..."
                      required
                    />

                    {ws.error && (
                      <p className="error-banner" role="alert">
                        <AlertCircle size={15} aria-hidden="true" />
                        <span>{ws.error}</span>
                      </p>
                    )}

                    <div className="launcher-footer">
                      <span className="char-counter">
                        {ws.rawText.length.toLocaleString()} /{" "}
                        {MAX_INPUT_CHARS.toLocaleString()} characters
                      </span>

                      <AuditButton
                        type="submit"
                        isLoading={ws.isAuditing}
                        loadingText="Running Scope Audit..."
                        disabled={!ws.rawText.trim()}
                      >
                        Audit Request
                      </AuditButton>
                    </div>
                  </form>
                </div>
              </div>
            </section>

            <footer className="site-footer">
              <a className="brand" href="#home">
                <span className="brand-mark">
                  <Check size={16} strokeWidth={3} />
                </span>
                <span>
                  brief<span className="brand-accent">ready</span>
                </span>
              </a>
              <span>Anti-Hallucination Scope Auditor · Quote-grounded by design</span>
              <a className="btn-ghost btn-ghost--sm" href="#start-audit">
                <Sparkles size={13} aria-hidden="true" />
                <span>Start Your Audit</span>
              </a>
            </footer>
          </main>
        )}
      </div>
    </>
  );
}
