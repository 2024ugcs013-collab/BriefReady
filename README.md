# BriefReady — Anti-Hallucination Scope Auditor

Turning messy client messages (WhatsApp, Slack, email) into traceable, assumption-free project briefs, quote-grounded deliverables checklists, and sharp client clarification questions for freelancers and small teams.

> **Core Principle:** Generic AI wrappers fill missing details with confident guesses. BriefReady separates explicitly stated client quotes from ambiguous wording and unresolved gaps — and programmatically blocks ungrounded claims from entering `Confirmed` or the Deliverables Checklist.

---

## System Invariants

1. **Zero-Assumption Invariant** — Nothing enters `Confirmed` or the Deliverables Checklist unless backed by a verbatim client quote or an explicit manual edit by the user (enforced by a runtime assertion in `compileWorkspace()`).
2. **Strict Provenance Separation** — Every requirement clearly carries one of three typed states: `Confirmed (Client Quote)`, `Confirmed (Edited by You)`, or `To be confirmed`.
3. **Zero-Crash Availability** — On timeout (`12s`), HTTP `503`/`429`, missing API key, or schema validation failure after 1 repair retry, BriefReady degrades transparently to a deterministic, quote-grounded fallback audit.
4. **Stateless Zero-Logging Privacy** — Zero accounts, zero external database, no server-side persistence or raw-text logging, `Cache-Control: no-store, no-cache, must-revalidate` on `/api/audit`, and browser-only versioned persistence (`briefready_state_v1`).

---

## Key Features

- **Landing Experience & Direct Launcher** — Interactive 3D hero scene (`Briefy`), animated 6-stage pipeline roadmap, and instant brief launcher with zero login or external integrations.
- **Split-Screen 4-Tab Workbench** — Pinned original client message on the left synced with 4 tabs on the right:
  1. **Scope Audit** — Filterable findings (`All`, `Confirmed`, `Unclear`, `Missing`), contradiction alerts, exact vs. normalized quote chips, provenance badges, and inline Resolve / Override controls.
  2. **Editable Brief** — Canonical 6-section brief where unresolved slots remain literally labeled `To be confirmed` until edited or promoted.
  3. **Deliverables Checklist** — Confirmed-only checklist with animated checkboxes, progress bar, and zero-leakage runtime guard.
  4. **Client Questions** — Gap-merged, `P0`/`P1`-ranked questions capped at 4–6 primary items (+ expandable overflow), with inline answer logging and reopening.
- **4 Built-In Validation Scenarios** — Canonical vague 1-liner (`general_software`), messy e-commerce WhatsApp brief (`web_ecommerce`), SaaS booking portal Slack thread (`web_saas_app`), and branding/negation-guard email (`design_branding`).
- **Sweep-Line Quote Highlighting** — Non-overlapping color + icon highlights (with keyboard support) linking pinned source quotes to audit cards via click-to-scroll pulse sync.
- **Opt-In Client-Side PII Scrubber** — Masks emails, phone numbers, and URLs into reversible tokens (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`) with span-remapped local restoration, preserving `.ai` filenames and English dot-words (e.g., `sign.in`, `log.in`, `built.in`).
- **Offline Local-Only Rule Mode** — Runs the deterministic pipeline with zero external Gemini API calls and a clear status banner.
- **Client-Reply Re-Audit Diff Mode (v1)** — Compares follow-up audits against prior confirmed quotes and displays a summary banner (`newly confirmed quotes · remaining blockers`).
- **One-Click Exports & Persistence** — Copy Client Questions as **WhatsApp/Slack**, **Email** (with subject line), or **Markdown**; copy the **Full Brief** as Markdown or Plain Text (with clipboard fallback); live animated Readiness Meter; safe SSR-hydrated `localStorage` persistence.

---

## 6-Stage Hybrid Pipeline

| Stage | Module | Responsibility & Safeguard |
| :--- | :--- | :--- |
| **1. Input Normalization** | `src/lib/normalizeInput.ts` | Cleans CRLF, invisible Unicode (`\u200B–\u200D`, `\uFEFF`), and excess whitespace; enforces a 10,000-character surrogate-safe cap without altering proper nouns. Runs identically on client and server for 1:1 UTF-16 offset parity. |
| **2. Signal & Smell Pre-Scan** | `src/lib/scanner/preScanner.ts` | Deterministic regex extracts hard-fact anchors (`date`, `duration`, `budget`, `count`) and IEEE-29148 ambiguity smells (`vague_adjective`, `elastic_deadline`, `open_ended_trap`, `hidden_complexity`) with clause/suffix negation and literal-noun guards. |
| **3. 2-Tier Playbook Retrieval** | `src/lib/playbooks/definitions.ts`, `retriever.ts` | Always applies Tier 1 (**5 Universal Pillars**). Combines non-overlapping lexical matching with cosine similarity over 18 local concept clusters (`fixed prototype norm`, `<15 ms`, zero DB) to gate Tier 2 domain probes at confidence `>= 0.75`. |
| **4. Structured Auditor LLM** | `src/lib/llm/prompt.ts`, `schema.ts`, `geminiAuditor.ts` | Isolates untrusted text inside escaped `<untrusted_client_request>` and `<previous_request_context>` XML boundaries. Uses `@google/genai` structured JSON output derived from Zod 4 `z.toJSONSchema()` (sanitizing unsupported keywords like `$schema`/`minLength`), with a 12s `AbortController` deadline, 1 transient `503` retry, 1 automatic JSON/Zod repair retry, and API-key redaction in errors. |
| **5. Quote-Verification Guardrail** | `src/lib/verifier/quoteVerifier.ts` | Verifies every claimed quote against the submitted text (exact substring first, then character-index-mapped normalization for whitespace, case, smart quotes/dashes, and Unicode). Blocks pure smells from `Confirmed`, verifies both quotes of contradictions, and logs intercepted hallucinations without storing client text. |
| **6. Workspace Compiler & Fallback** | `src/lib/verifier/compileWorkspace.ts`, `fallbackAudit.ts` | Pure TypeScript compiler runs the sweep-line interval merger (`unclear` wins overlaps while preserving `linkedAuditIds`), deduplicates and caps questions at 4–6 primary + overflow, computes Readiness Score (capped at `90%` with `P0` blockers, `95%` with `P1`s), enforces the checklist invariant assertion, and provides rule-based fallback. |

### Canonical 6-Bucket Taxonomy

| Key | Section | Scope |
| :--- | :--- | :--- |
| `deliverables_pages` | Deliverables & Pages | Explicit outputs, page counts, screens, file formats |
| `features` | Features & Functionality | User actions, workflows, forms, auth, payments, booking |
| `constraints` | Constraints & Tech Rules | Budget, platform, tech stack, exclusions, shipping/tax rules |
| `dates_timeline` | Dates & Timeline | Target launch dates, milestones, explicit durations |
| `responsibilities_content` | Content & Responsibilities | Copy, images, logos, domain, hosting, and account ownership |
| `definition_of_done` | Definition of Done | Acceptance criteria, revision rounds, testing & handover |

### 2-Tier Playbook Domains

- **Tier 1 (Always On):** 5 Universal Pillars (`deliverables_pages`, `features`, `responsibilities_content`, `dates_timeline`, `definition_of_done`).
- **Tier 2 (Confidence `>= 0.75`, negation-safe):** `web_marketing`, `web_ecommerce`, `web_saas_app`, `design_branding`, plus `general_software` (safe default with zero extra probes).

---

## Tech Stack

- **Framework & Language:** Next.js `16.5.3` (App Router), React `19.3.1`, TypeScript `5.9.3` (`strict`, `noUncheckedIndexedAccess`)
- **UI & Motion:** Tailwind CSS `4.3.5`, custom CSS (`globals.css`, `workbench.css`), Framer Motion `15.0.3`, Lucide React `1.96.0`, `clsx` `2.1.1`, `tailwind-merge` `3.7.3`
- **AI & Schema Validation:** `@google/genai` `2.32.0`, Zod `4.6.7`
- **Testing & Tooling:** Vitest `4.1.12`, ESLint `9.39.5`, `eslint-config-next` `16.5.3`, `tsx` `4.23.16`
- **Runtime:** Node.js `>= 20.9.0`

---

## API Reference

### `POST /api/audit`

Stateless route handler (`dynamic = "force-dynamic"`, `Cache-Control: no-store, no-cache, must-revalidate`, `256 KB` body cap returning `413` if exceeded).

**Request body:**

```json
{
  "rawText": "Need an online store with 40 products, UPI, ASAP.",
  "mode": "auto",
  "privacyScrubbed": false,
  "previousAuditText": "optional prior message for re-audit diff",
  "previousConfirmedQuotes": ["optional prior confirmed quotes"]
}
```

---

## Repository Structure

```text
BriefReady/
├── docs/
│   └── EVALUATION_REPORT.md        # Generated benchmark report (15 golden cases + 12 traps)
├── scripts/
│   └── generateEvalReport.ts       # Evaluation report runner (`npm run eval:report`)
├── src/
│   ├── app/
│   │   ├── api/audit/route.ts      # Stateless POST /api/audit handler (no-store, 256 KB cap)
│   │   ├── globals.css
│   │   ├── workbench.css
│   │   ├── layout.tsx
│   │   └── page.tsx
│   ├── components/
│   │   ├── tabs/                   # ScopeAuditTab, EditableBriefTab, DeliverablesChecklistTab, ClientQuestionsTab
│   │   ├── AmbientBackground.tsx
│   │   ├── AuditButton.tsx
│   │   ├── AuditTransparencyPill.tsx
│   │   ├── BriefReadyLanding.tsx
│   │   ├── HeroScene3D.tsx
│   │   ├── LeftPane.tsx
│   │   ├── ParticleDissolveLayer.tsx
│   │   ├── ReadinessMeter.tsx
│   │   ├── RightPane.tsx
│   │   ├── SceneParticleEffect.tsx
│   │   ├── StatusIndicator.tsx
│   │   ├── SweepLineHighlighter.tsx
│   │   ├── TopBar.tsx
│   │   └── WorkbenchView.tsx
│   ├── fixtures/
│   │   ├── mockAudit.json          # Test fixture
│   │   └── scenarios.ts            # 4 built-in validation scenarios
│   ├── hooks/
│   │   └── useWorkspace.ts         # Client workspace state, API call, PII restore & sync
│   ├── lib/
│   │   ├── llm/                    # prompt.ts, schema.ts, geminiAuditor.ts
│   │   ├── playbooks/              # definitions.ts, retriever.ts
│   │   ├── privacy/                # piiScrubber.ts
│   │   ├── scanner/                # preScanner.ts
│   │   ├── ui/                     # storage.ts
│   │   ├── verifier/               # quoteVerifier.ts, compileWorkspace.ts, fallbackAudit.ts
│   │   ├── auditPipeline.ts        # Full 6-stage orchestration + computeAuditDiff()
│   │   └── normalizeInput.ts       # Stage 1 surrogate-safe normalizer
│   ├── types/
│   │   └── briefready.ts           # Shared domain contracts & constants
│   └── utils/
│       └── copyFormatters.ts       # WhatsApp/Slack, Email, Markdown, Full Brief exporters
└── tests/
    ├── auditRoute.test.ts          # 8 tests: route validation, fallback, diff, PII restoration
    ├── goldenCases.ts              # 15 golden cases with hostile mock LLM payloads
    ├── llmAuditor.test.ts          # 11 tests: schema, XML isolation, timeout, 503 & repair retries
    ├── stage1To3.test.ts           # 13 tests: normalizer, PII scrubber, preScanner, playbooks
    └── verifier.test.ts            # 14 tests: quote verifier, sweep-line, compiler, golden suite
```

---

## Scripts, Tests & Evaluation

| Command | Description |
| :--- | :--- |
| `npm test` | Run all Vitest suites (`46/46` passing across 4 files) |
| `npm run test:watch` | Run Vitest in watch mode |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm run lint` | Run `eslint .` |
| `npm run eval:report` | Regenerate `docs/EVALUATION_REPORT.md` |

### Latest Benchmark Snapshot (`docs/EVALUATION_REPORT.md`)

Evaluated across **15 golden cases** (deterministic hostile mock LLM payloads + `10 ms` forced-timeout fallback runs) and **12 seeded IEEE-29148 ambiguity traps**:

| Metric | Target | Measured | Status |
| :--- | :--- | :--- | :---: |
| Quote Grounding Precision | `100%` | **100%** (`31/31`) | PASS |
| Unverified Checklist Leakage | `0%` | **0%** (`0/10` leaked; `15` hallucinations blocked) | PASS |
| Vague-Term Recall (IEEE-29148) | `> 90%` | **100%** (`12/12`) | PASS |
| Crash-Free Rate (Pipeline + Timeout Fallback) | `100%` | **100%** (`30/30` runs) | PASS |
| Median Verification & Fallback Latency | `< 5,000 ms` | **14.7 ms** | PASS |

> **Scope note:** The benchmark above verifies the deterministic pipeline, hostile-mock hallucination blocking, and forced-timeout fallback — it does **not** measure live Gemini API network latency or accuracy.

---

## Known Limitations & Current Gaps

- **Audit Transparency popover unmounted:** `src/components/AuditTransparencyPill.tsx` is imported in `TopBar.tsx` but not currently rendered in the header JSX (execution status banners still display inside `WorkbenchView.tsx`).
- **Re-audit PII caveat:** When `PII Scrub` is enabled and a user re-audits, `useWorkspace.ts` sends `previousAuditText` and `previousConfirmedQuotes` unscrubbed to `POST /api/audit` (the server re-scrubs them before calling Gemini, so Gemini never sees raw PII, but raw text still leaves the browser on re-audit). Toggling `PII Scrub` on and re-auditing identical text also triggers a diff banner.
- **Offline mode transport:** `offline_rules` mode makes zero external Gemini API calls, but still POSTs to `/api/audit` rather than executing purely in-browser.
- **Re-Audit Diff Mode (v1):** Shows a summary count banner only — no per-card `Newly Confirmed` badges, side-by-side diff view, or 1-click UI buttons for the `followUpReply` samples in `src/fixtures/scenarios.ts`.
- **Thinking budget guard:** `thinkingConfig: { thinkingBudget: 0 }` is currently only enabled when `GEMINI_MODEL` matches `/gemini-2\.5-flash/i` (not `gemini-3.5-flash-lite`).
- **Minor UX/parity gaps:** Inline edits do not re-render left-pane highlights; `promoteBriefSlot()` only auto-adds `deliverables_pages` (not `features`) to the checklist; reopening a question does not revert linked audit cards/brief slots; copy exports include primary open questions only; the `Copy Full Brief` menu lacks click-outside/Escape dismissal; `textarea` `maxLength` can slice pasted emoji past 10,000 UTF-16 code units before `normalizeInput()` runs; custom checklist item creation and PDF/CSV/Notion exports are not yet built.
- **Docs & live eval:** `DISCLOSURES.md`, real freelancer interview notes, and live Gemini API evaluation runs are not yet committed to the repo.

---

## Round 3 Roadmap

1. **Multi-Turn Client-Reply Thread & Visual Scope-Change Diff Engine** — Dedicated client-reply ingestion, versioned local audit history, side-by-side Before/After diff view, per-card `Newly Confirmed` / `Modified` / `Still Open` / `Newly Added` badges, and delta sign-off exports.
2. **True Air-Gapped In-Browser Execution & Hardened Privacy Vault** — Pure browser-side execution for Offline Mode (zero network requests), client-side scrubbing of `previousAuditText`/`previousConfirmedQuotes` prior to POST, expanded PII masking (GST/PAN/UPI handles, addresses, optional names), Pre-Send Redaction Preview modal, and restoring the live `AuditTransparencyPill` in `TopBar`.
3. **Dense-Embedding Hybrid Playbook Retrieval & Live Adversarial Evaluation Suite** — Upgrade Stage 3 from 18 local concept clusters to true hybrid dense-embedding retrieval with expanded domain playbooks, fix `thinkingConfig` handling across configurable models, add `DISCLOSURES.md`, and publish live-Gemini benchmarks across 30+ real anonymized client briefs.

---

## Team

| Member | Role | Primary Ownership |
| :--- | :--- | :--- |
| **Bibhu Kumar Singh** | AI, Playbooks & Extraction Lead | `src/lib/playbooks/`, `src/lib/llm/` |
| **Tapasya Chaturvedi** | Verification, Fallback & QA Lead | `src/lib/scanner/`, `src/lib/verifier/`, `/api/audit`, `tests/`, eval report |
| **Diya Sahu** | Frontend Workbench & UX Lead | `src/app/`, `src/components/`, `src/hooks/`, `src/utils/`, `src/lib/ui/` |
| **Vivek Chaudhary** | Product, Research & Docs Lead | Validation scenarios, user research, disclosures, pitch decks & roadmap |
