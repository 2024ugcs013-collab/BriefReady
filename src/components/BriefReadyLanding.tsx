"use client";

import { useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowRight,
  Check,
  FileCheck2,
  MessageCircleQuestion,
  ScanSearch,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { AuditResponse } from "@/types/briefready";

const sampleBrief =
  "We need a simple ecommerce website with around 5 pages. Launch in about 6 weeks. Budget is flexible. Include product pages and checkout. The client will provide photos. Make it feel premium.";

const lessons = [
  {
    title: "Drop in the request",
    description:
      "Paste a client message, meeting notes, or a rough project idea. No special format needed.",
    speech: "First, show me what the client actually said. I’ll keep their words close.",
    icon: MessageCircleQuestion,
  },
  {
    title: "Spot the fuzzy bits",
    description:
      "BriefReady separates clear commitments from vague wording, missing details, and risky assumptions.",
    speech: "“Make it premium” sounds nice. But what does premium mean to this client?",
    icon: ScanSearch,
  },
  {
    title: "Leave with a clearer brief",
    description:
      "Get a quote-grounded scope, a deliverables checklist, and the next questions to ask.",
    speech: "Now you have a plan you can check with the client—not a guess dressed up as a fact.",
    icon: FileCheck2,
  },
];

function InstructorBot({ lesson }: { lesson: number }) {
  return (
    <div className={`instructor-illustration instructor-illustration--${lesson}`}>
      <div className="instructor-spark instructor-spark--one">✦</div>
      <div className="instructor-spark instructor-spark--two">✧</div>
      <svg
        className="instructor-bot"
        viewBox="0 0 300 330"
        role="img"
        aria-label="BriefReady’s friendly robot instructor waving hello"
      >
        <defs>
          <linearGradient id="bot-shell" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#dfe7ef" />
          </linearGradient>
          <linearGradient id="bot-screen" x1="0" x2="0.8" y1="0" y2="1">
            <stop offset="0" stopColor="#32324d" />
            <stop offset="1" stopColor="#17182c" />
          </linearGradient>
        </defs>
        <g className="bot-antenna">
          <path d="M150 40V24" stroke="#7186a1" strokeWidth="5" strokeLinecap="round" />
          <circle cx="150" cy="18" r="8" fill="#90dbf7" stroke="#fff" strokeWidth="4" />
        </g>
        <g className="bot-ears">
          <path d="m68 77-25-30 4 41" fill="url(#bot-shell)" stroke="#aab8c7" strokeWidth="3" strokeLinejoin="round" />
          <path d="m232 77 25-30-4 41" fill="url(#bot-shell)" stroke="#aab8c7" strokeWidth="3" strokeLinejoin="round" />
          <path d="m55 66-6-12 2 17" fill="#81d4f5" />
          <path d="m245 66 6-12-2 17" fill="#81d4f5" />
        </g>
        <g className="bot-head">
          <rect x="57" y="46" width="186" height="145" rx="68" fill="url(#bot-shell)" stroke="#aab8c7" strokeWidth="3" />
          <rect x="69" y="57" width="162" height="123" rx="58" fill="url(#bot-screen)" />
          <ellipse cx="112" cy="112" rx="8" ry="11" fill="#fff" className="bot-eye" />
          <ellipse cx="188" cy="112" rx="8" ry="11" fill="#fff" className="bot-eye bot-eye--right" />
          <circle cx="93" cy="132" r="5" fill="#f3a5b4" />
          <circle cx="207" cy="132" r="5" fill="#f3a5b4" />
          <path d="M128 137q22 18 44 0" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
        </g>
        <g className="bot-body">
          <path d="M118 186q32-20 64 0l17 82q-49 48-98 0z" fill="url(#bot-shell)" stroke="#aab8c7" strokeWidth="3" />
          <path d="M118 186q32-20 64 0l-10 23q-22 13-44 0z" fill="#8796a8" />
          <path d="M101 266q49 16 98 0l-10 20q-39 17-78 0z" fill="#78879a" />
          <circle cx="150" cy="235" r="9" fill="#91d9f5" stroke="#fff" strokeWidth="3" />
        </g>
        <g className="bot-arm bot-arm--left">
          <path d="M112 200q-17 1-27 21l-22 45q-7 14 8 21l8 3q12 4 19-9l25-42" fill="url(#bot-shell)" stroke="#aab8c7" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="76" cy="275" r="7" fill="#91d9f5" />
        </g>
        <g className="bot-arm bot-arm--right">
          <path d="M188 200q17 1 27 21l22 45q7 14-8 21l-8 3q-12 4-19-9l-25-42" fill="url(#bot-shell)" stroke="#aab8c7" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="224" cy="275" r="7" fill="#91d9f5" />
        </g>
      </svg>
      <div className="instructor-caption">
        <span className="online-dot" />
        <span>Briefy · your scope coach</span>
      </div>
    </div>
  );
}

function isErrorPayload(value: unknown): value is { error: string } {
  return (
    typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string"
  );
}

export default function BriefReadyLanding() {
  const [activeLesson, setActiveLesson] = useState(0);
  const [brief, setBrief] = useState(sampleBrief);
  const [audit, setAudit] = useState<AuditResponse | null>(null);
  const [error, setError] = useState("");
  const [isAuditing, setIsAuditing] = useState(false);

  async function handleAudit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setAudit(null);
    setIsAuditing(true);

    try {
      const response = await fetch("/api/audit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: brief, mode: "offline_rules" }),
      });
      const payload: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          isErrorPayload(payload)
            ? payload.error
            : "The audit could not be completed. Please try again.",
        );
      }

      setAudit(payload as AuditResponse);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The audit could not be completed. Please try again.",
      );
    } finally {
      setIsAuditing(false);
    }
  }

  return (
    <main>
      <header className="site-header" id="home">
        <a className="brand" href="#home" aria-label="BriefReady home">
          <span className="brand-mark"><Check size={17} strokeWidth={3} /></span>
          <span>brief<span className="brand-accent">ready</span></span>
        </a>
        <nav className="site-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#why-briefready">Why BriefReady</a>
        </nav>
        <a className="header-cta" href="#try-it">
          Try a sample <ArrowRight size={16} />
        </a>
      </header>

      <section className="hero-section">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> YOUR SCOPE, WITHOUT THE GUESSWORK</div>
          <h1>Good projects<br />start with <span>clearer briefs.</span></h1>
          <p className="hero-description">
            Turn messy client messages into a scope you can stand behind.
            Find what’s clear, what’s missing, and what to ask next.
          </p>
          <div className="hero-actions">
            <a className="button button-primary" href="#try-it">
              Try a sample audit <ArrowRight size={18} />
            </a>
            <a className="text-link" href="#how-it-works">
              Meet your scope coach <ArrowDown size={16} />
            </a>
          </div>
          <div className="hero-proof">
            <ShieldCheck size={17} />
            <span>Every finding stays grounded in the request</span>
          </div>
        </div>

        <div className="hero-art">
          <div className="hero-art-grid" />
          <div className="speech-bubble" aria-live="polite">
            <span className="speech-label">BRIEFY SAYS</span>
            <p>{lessons[activeLesson]?.speech ?? "Let’s make the scope clearer together."}</p>
          </div>
          <InstructorBot lesson={activeLesson} />
          <div className="hero-note hero-note--left">
            <span className="note-icon note-icon--blue"><ScanSearch size={16} /></span>
            <span><strong>Find the fuzzy bits</strong><small>Before they become surprises</small></span>
          </div>
          <div className="hero-note hero-note--right">
            <span className="note-icon note-icon--green"><ShieldCheck size={16} /></span>
            <span><strong>Keep the proof</strong><small>Client quotes stay attached</small></span>
          </div>
          <span className="art-orbit art-orbit--one" />
          <span className="art-orbit art-orbit--two" />
        </div>
      </section>

      <section className="trust-strip" id="why-briefready" aria-label="BriefReady benefits">
        <div><ShieldCheck size={19} /><span>Quote-grounded, not invented</span></div>
        <span className="trust-divider" />
        <div><ScanSearch size={19} /><span>Ambiguity made visible</span></div>
        <span className="trust-divider" />
        <div><MessageCircleQuestion size={19} /><span>Better questions, sooner</span></div>
      </section>

      <section className="workflow-section section-shell" id="how-it-works">
        <div className="section-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> THREE SMALL STEPS</div>
            <h2>From “what do they mean?”<br />to “here’s the plan.”</h2>
          </div>
          <p>Click a step and Briefy will walk you through it. No project-management jargon required.</p>
        </div>
        <div className="workflow-grid">
          {lessons.map((lesson, index) => {
            const Icon = lesson.icon;
            return (
              <button
                className={`workflow-card${activeLesson === index ? " workflow-card--active" : ""}`}
                key={lesson.title}
                type="button"
                onClick={() => setActiveLesson(index)}
                aria-pressed={activeLesson === index}
              >
                <span className="workflow-topline">
                  <span className="step-number">0{index + 1}</span>
                  <span className="workflow-icon"><Icon size={20} /></span>
                </span>
                <span className="workflow-title">{lesson.title}</span>
                <span className="workflow-description">{lesson.description}</span>
                <span className="workflow-link">{activeLesson === index ? "Briefy is teaching this" : "Show me"} <ArrowRight size={15} /></span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="demo-section" id="try-it">
        <div className="demo-inner">
          <div className="demo-intro">
            <div className="eyebrow eyebrow--light"><span className="eyebrow-dot" /> YOUR FIRST SCOPE CHECK</div>
            <h2>Let’s see what’s<br />hiding in the brief.</h2>
            <p>Try the sample or paste a real request. This demo runs in offline mode, so your text stays on this app.</p>
            <div className="demo-privacy"><ShieldCheck size={17} /> Offline rules · no AI API call</div>
            <div className="demo-decoration" aria-hidden="true">
              <span className="demo-star">✳</span>
              <span className="demo-loop" />
            </div>
          </div>
          <div className="audit-card">
            <div className="audit-card-header">
              <div><span className="audit-card-kicker">SCOPE CHECK</span><h3>Your client’s request</h3></div>
              <span className="offline-pill"><span /> OFFLINE</span>
            </div>
            <form onSubmit={handleAudit}>
              <label className="sr-only" htmlFor="brief-input">Paste a project request</label>
              <textarea
                id="brief-input"
                className="brief-input"
                value={brief}
                onChange={(event) => {
                  setBrief(event.target.value);
                  setAudit(null);
                  setError("");
                }}
                maxLength={10_000}
                placeholder="Paste a client message or project request..."
                required
              />
              <div className="audit-form-footer">
                <span>{brief.length.toLocaleString()} / 10,000 characters</span>
                <button className="button button-primary audit-submit" type="submit" disabled={isAuditing || !brief.trim()}>
                  {isAuditing ? "Checking scope..." : "Check my scope"} <ArrowRight size={17} />
                </button>
              </div>
            </form>
            {error && <p className="audit-error" role="alert">{error}</p>}
            {audit && (
              <div className="audit-result" aria-live="polite">
                <div className="result-heading">
                  <span className="result-check"><Check size={16} /></span>
                  <div><strong>Your scope snapshot</strong><span>Offline rules · {audit.transparency.latencyMs} ms</span></div>
                </div>
                <div className="result-stats">
                  <div><strong>{audit.workspace.readiness.score}%</strong><span>readiness</span></div>
                  <div><strong>{audit.workspace.readiness.confirmedCount}</strong><span>clear items</span></div>
                  <div><strong>{audit.workspace.readiness.p0Blockers}</strong><span>open blockers</span></div>
                </div>
                {audit.workspace.auditCards.length > 0 && (
                  <ul className="result-findings">
                    {audit.workspace.auditCards.slice(0, 3).map((card) => (
                      <li key={card.id}>
                        <span className={`finding-dot finding-dot--${card.status}`} />
                        <span><strong>{card.title}</strong>{card.quote && <small>“{card.quote}”</small>}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <a className="brand" href="#home">
          <span className="brand-mark"><Check size={17} strokeWidth={3} /></span>
          <span>brief<span className="brand-accent">ready</span></span>
        </a>
        <span>Make the next conversation a clearer one.</span>
        <a className="footer-link" href="#try-it">Try the scope check <Sparkles size={15} /></a>
      </footer>
    </main>
  );
}
