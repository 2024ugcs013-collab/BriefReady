"use client";

import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Check,
  FileCheck2,
  Layers,
  Lock,
  MessageCircleQuestion,
  ScanSearch,
  ShieldCheck,
  SlidersHorizontal,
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
    title: "Input Normalization",
    description:
      "Trims stray whitespace and enforces the 10,000-character cap while preserving proper nouns and exact brand names.",
    speech:
      "First I clean stray whitespace and cap at 10,000 chars — without touching brand names.",
    icon: SlidersHorizontal,
  },
  {
    title: "Signal & Smell Pre-Scan",
    description:
      "Deterministic regex captures hard-fact anchors (dates, budgets, counts) and IEEE-29148 ambiguity smells before AI runs.",
    speech:
      "Regex locks in exact dates, budgets, and vague words like 'modern' or 'ASAP' before AI runs.",
    icon: ScanSearch,
  },
  {
    title: "2-Tier Playbook Retrieval",
    description:
      "Always applies the 5 Universal Pillars and adds domain probes only when confidence reaches ≥ 0.75 (negation-safe).",
    speech:
      "5 Universal Pillars always run. Domain probes join only at 75%+ confidence, ignoring negations.",
    icon: Layers,
  },
  {
    title: "Structured Auditor LLM",
    description:
      "Isolates client text in <untrusted_client_request> XML tags with Gemini JSON schema decoding, Zod validation, and 1 repair retry.",
    speech:
      "Gemini reads isolated client data under strict JSON schema — with zero room for prompt injection.",
    icon: Sparkles,
  },
  {
    title: "Quote-Verification Guardrail",
    description:
      "Verifies every claimed quote verbatim (exact or offset-mapped normalized) and blocks fabricated claims from Confirmed.",
    speech:
      "No exact quote in the message? Blocked programmatically. Hallucinations never enter Confirmed.",
    icon: ShieldCheck,
  },
  {
    title: "Workspace Compiler",
    description:
      "Pure TypeScript compiles the 6-part editable brief, confirmed-only checklist, 4–6 P0/P1 questions, and Readiness Score.",
    speech:
      "Everything compiles into 4 synced tabs with 0% unverified checklist leakage.",
    icon: FileCheck2,
  },
];

const ROADMAP_GRADIENTS: ReadonlyArray<readonly [string, string]> = [
  ["#5b6ef0", "#6972f0"],
  ["#6972f0", "#7a76f0"],
  ["#7a76f0", "#6c8ae8"],
  ["#6c8ae8", "#4ca3c7"],
  ["#4ca3c7", "#38b2a5"],
];

export default function BriefReadyLanding() {
  const ws = useWorkspace();
  const [activeLesson, setActiveLesson] = useState(0);
  const roadmapRef = useRef<HTMLDivElement | null>(null);
  const isRoadmapInView = useInView(roadmapRef, { once: true, amount: 0.15 });
  const prefersReducedMotion = useReducedMotion();
  const roadmapRevealed = Boolean(prefersReducedMotion || isRoadmapInView);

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
                    6-Stage Hybrid Pipeline
                  </div>
                  <h2>
                    From &ldquo;what do they mean?&rdquo;
                    <br />
                    to &ldquo;here&apos;s the verified plan.&rdquo;
                  </h2>
                </div>
              </div>

              <style>{`
                /* Sequential 1-by-1 Roadmap:
                   Step duration = 220ms, Path draw duration = 200ms, Cycle = 420ms
                   01 appears (0–220) -> Path 01→02 draws (220–420) ->
                   02 appears (420–640) -> Path 02→03 draws (640–840) -> ... ->
                   06 appears (2100–2320) */
                #how-it-works .roadmap-list {
                  position: relative;
                  display: flex;
                  flex-direction: column;
                  width: 100%;
                }

                #how-it-works .roadmap-row {
                  position: relative;
                  display: grid;
                  grid-template-columns: minmax(0, 1fr) 96px minmax(0, 1fr);
                  align-items: start;
                  pointer-events: none;
                }

                #how-it-works .roadmap-row:not(:last-child) {
                  margin-bottom: -46px;
                }

                /* Card wrapper handles entrance opacity & slide so .workflow-card:hover keeps working */
                #how-it-works .roadmap-card-motion {
                  grid-row: 1;
                  width: 100%;
                  pointer-events: auto;
                  opacity: 0;
                  transform: translate3d(var(--slide-x, -18px), 8px, 0) scale(0.985);
                  transition:
                    opacity 220ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--step-idx) * 420ms),
                    transform 220ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--step-idx) * 420ms);
                }

                #how-it-works .roadmap-row[data-side="left"] .roadmap-card-motion {
                  grid-column: 1;
                  --slide-x: -18px;
                }

                #how-it-works .roadmap-row[data-side="right"] .roadmap-card-motion {
                  grid-column: 3;
                  --slide-x: 18px;
                }

                #how-it-works .roadmap-list[data-revealed="true"] .roadmap-card-motion {
                  opacity: 1;
                  transform: translate3d(0, 0, 0) scale(1);
                }

                #how-it-works .roadmap-card-motion .workflow-card {
                  width: 100%;
                }

                /* Center connector channel */
                #how-it-works .roadmap-spine {
                  position: relative;
                  grid-column: 2;
                  grid-row: 1;
                  align-self: stretch;
                  min-height: 92px;
                }

                /* Desktop curved S-path SVG between consecutive card nodes */
                #how-it-works .roadmap-svg-desktop {
                  position: absolute;
                  inset: 46px 0 0 0;
                  width: 100%;
                  height: calc(100% - 46px);
                  overflow: visible;
                  z-index: 1;
                  pointer-events: none;
                }

                #how-it-works .roadmap-svg-mobile {
                  display: none;
                }

                #how-it-works .roadmap-path-stroke {
                  fill: none;
                  stroke-width: 3;
                  stroke-linecap: round;
                  stroke-dasharray: 1;
                  stroke-dashoffset: 1;
                  opacity: 0;
                  transition:
                    opacity 1ms linear calc(var(--step-idx) * 420ms + 220ms),
                    stroke-dashoffset 200ms cubic-bezier(0.35, 0, 0.25, 1) calc(var(--step-idx) * 420ms + 220ms);
                }

                #how-it-works .roadmap-path-glow {
                  fill: none;
                  stroke-width: 9;
                  stroke-linecap: round;
                  stroke-dasharray: 1;
                  stroke-dashoffset: 1;
                  opacity: 0;
                  filter: blur(4px);
                  transition:
                    opacity 1ms linear calc(var(--step-idx) * 420ms + 220ms),
                    stroke-dashoffset 200ms cubic-bezier(0.35, 0, 0.25, 1) calc(var(--step-idx) * 420ms + 220ms);
                }

                #how-it-works .roadmap-list[data-revealed="true"] .roadmap-path-stroke {
                  opacity: 1;
                  stroke-dashoffset: 0;
                }

                #how-it-works .roadmap-list[data-revealed="true"] .roadmap-path-glow {
                  opacity: 0.26;
                  stroke-dashoffset: 0;
                }

                /* Milestone anchor node sitting directly on each card's inner edge */
                #how-it-works .roadmap-node {
                  position: absolute;
                  top: 46px;
                  width: 18px;
                  height: 18px;
                  border-radius: 50%;
                  display: grid;
                  place-items: center;
                  background: var(--pure-white);
                  border: 2px solid var(--periwinkle);
                  box-shadow: 0 4px 12px rgba(74, 80, 140, 0.14);
                  z-index: 3;
                  opacity: 0;
                  transform: translate(-50%, -50%) scale(0.35);
                  transition:
                    opacity 180ms ease calc(var(--step-idx) * 420ms),
                    transform 220ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--step-idx) * 420ms),
                    border-color 200ms ease 0ms,
                    box-shadow 200ms ease 0ms;
                }

                #how-it-works .roadmap-row[data-side="left"] .roadmap-node {
                  left: 0;
                }

                #how-it-works .roadmap-row[data-side="right"] .roadmap-node {
                  left: 100%;
                }

                #how-it-works .roadmap-list[data-revealed="true"] .roadmap-node {
                  opacity: 1;
                  transform: translate(-50%, -50%) scale(1);
                }

                #how-it-works .roadmap-node-core {
                  width: 7px;
                  height: 7px;
                  border-radius: 50%;
                  background: linear-gradient(135deg, #5b6ef0, #38b2a5);
                  box-shadow: 0 0 8px rgba(91, 110, 240, 0.45);
                }

                #how-it-works .roadmap-row--active .roadmap-node {
                  border-color: #5b6ef0;
                  box-shadow:
                    0 0 0 5px rgba(91, 110, 240, 0.14),
                    0 0 14px rgba(184, 240, 229, 0.7);
                }

                /* Mobile: single-column left rail with sequential vertical path draw */
                #how-it-works .roadmap-arm-mobile {
                  display: none;
                }

                @media (max-width: 860px) {
                  #how-it-works .roadmap-row {
                    grid-template-columns: 48px minmax(0, 1fr);
                  }

                  #how-it-works .roadmap-row:not(:last-child) {
                    margin-bottom: 18px;
                  }

                  #how-it-works .roadmap-spine {
                    grid-column: 1;
                  }

                  #how-it-works .roadmap-row[data-side="left"] .roadmap-card-motion,
                  #how-it-works .roadmap-row[data-side="right"] .roadmap-card-motion {
                    grid-column: 2;
                    --slide-x: 16px;
                  }

                  #how-it-works .roadmap-svg-desktop {
                    display: none;
                  }

                  #how-it-works .roadmap-svg-mobile {
                    display: block;
                    position: absolute;
                    left: 0;
                    top: 46px;
                    width: 100%;
                    height: calc(100% + 18px);
                    overflow: visible;
                    z-index: 1;
                    pointer-events: none;
                  }

                  #how-it-works .roadmap-row[data-side="left"] .roadmap-node,
                  #how-it-works .roadmap-row[data-side="right"] .roadmap-node {
                    left: 50%;
                  }

                  #how-it-works .roadmap-arm-mobile {
                    display: block;
                    position: absolute;
                    left: 50%;
                    top: 46px;
                    width: 50%;
                    height: 2px;
                    margin-top: -1px;
                    background: linear-gradient(to right, #5b6ef0, rgba(154, 158, 224, 0.45));
                    transform-origin: left center;
                    transform: scaleX(0);
                    opacity: 0;
                    z-index: 2;
                    transition:
                      opacity 1ms linear calc(var(--step-idx) * 420ms),
                      transform 140ms cubic-bezier(0.22, 1, 0.36, 1) calc(var(--step-idx) * 420ms);
                  }

                  #how-it-works .roadmap-list[data-revealed="true"] .roadmap-arm-mobile {
                    opacity: 1;
                    transform: scaleX(1);
                  }
                }

                @media (prefers-reduced-motion: reduce) {
                  #how-it-works .roadmap-card-motion {
                    opacity: 1;
                    transform: none;
                  }

                  #how-it-works .roadmap-node {
                    opacity: 1;
                    transform: translate(-50%, -50%) scale(1);
                  }

                  #how-it-works .roadmap-path-stroke {
                    opacity: 1;
                    stroke-dashoffset: 0;
                  }

                  #how-it-works .roadmap-path-glow {
                    opacity: 0.24;
                    stroke-dashoffset: 0;
                  }

                  #how-it-works .roadmap-arm-mobile {
                    opacity: 1;
                    transform: scaleX(1);
                  }
                }
              `}</style>

              <div
                ref={roadmapRef}
                className="roadmap-list"
                data-revealed={roadmapRevealed ? "true" : "false"}
              >
                {LESSONS.map((lesson, idx) => {
                  const Icon = lesson.icon;
                  const active = activeLesson === idx;
                  const isLeft = idx % 2 === 0;
                  const isLast = idx === LESSONS.length - 1;
                  const curveD = isLeft
                    ? "M 0 0 C 48 0, 48 100, 96 100"
                    : "M 96 0 C 48 0, 48 100, 0 100";
                  const [gradStart, gradEnd] = ROADMAP_GRADIENTS[idx] ?? [
                    "#5b6ef0",
                    "#38b2a5",
                  ];

                  return (
                    <div
                      key={lesson.title}
                      className={`roadmap-row${active ? " roadmap-row--active" : ""}`}
                      data-side={isLeft ? "left" : "right"}
                      style={{ "--step-idx": idx } as CSSProperties}
                    >
                      <div className="roadmap-spine" aria-hidden="true">
                        {!isLast && (
                          <>
                            <svg
                              className="roadmap-svg-desktop"
                              viewBox="0 0 96 100"
                              preserveAspectRatio="none"
                            >
                              <defs>
                                <linearGradient
                                  id={`roadmap-grad-d-${idx}`}
                                  x1="0%"
                                  y1="0%"
                                  x2="0%"
                                  y2="100%"
                                >
                                  <stop offset="0%" stopColor={gradStart} />
                                  <stop offset="100%" stopColor={gradEnd} />
                                </linearGradient>
                              </defs>
                              <path
                                d={curveD}
                                pathLength={1}
                                vectorEffect="non-scaling-stroke"
                                stroke={`url(#roadmap-grad-d-${idx})`}
                                className="roadmap-path-glow"
                              />
                              <path
                                d={curveD}
                                pathLength={1}
                                vectorEffect="non-scaling-stroke"
                                stroke={`url(#roadmap-grad-d-${idx})`}
                                className="roadmap-path-stroke"
                              />
                            </svg>

                            <svg
                              className="roadmap-svg-mobile"
                              viewBox="0 0 48 100"
                              preserveAspectRatio="none"
                            >
                              <defs>
                                <linearGradient
                                  id={`roadmap-grad-m-${idx}`}
                                  x1="0%"
                                  y1="0%"
                                  x2="0%"
                                  y2="100%"
                                >
                                  <stop offset="0%" stopColor={gradStart} />
                                  <stop offset="100%" stopColor={gradEnd} />
                                </linearGradient>
                              </defs>
                              <path
                                d="M 24 0 L 24 100"
                                pathLength={1}
                                vectorEffect="non-scaling-stroke"
                                stroke={`url(#roadmap-grad-m-${idx})`}
                                className="roadmap-path-glow"
                              />
                              <path
                                d="M 24 0 L 24 100"
                                pathLength={1}
                                vectorEffect="non-scaling-stroke"
                                stroke={`url(#roadmap-grad-m-${idx})`}
                                className="roadmap-path-stroke"
                              />
                            </svg>
                          </>
                        )}

                        <span className="roadmap-arm-mobile" />
                        <span className="roadmap-node">
                          <span className="roadmap-node-core" />
                        </span>
                      </div>

                      <div className="roadmap-card-motion">
                        <button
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
                        </button>
                      </div>
                    </div>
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
                      <h3>Paste a message to audit</h3>
                    </div>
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
          </main>
        )}
      </div>
    </>
  );
}
