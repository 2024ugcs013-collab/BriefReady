# BriefReady System Audit — Gaps & Fixes Log

This document records the gaps and bugs identified during the pre-Step-3 full-system audit across Steps 0–2 and the implemented fixes.

---

## Bug 1 (High): Downgraded Hallucinations Leaked Into Client Questions & Suppressed Universal Pillars
- **Where:** `src/lib/verifier/quoteVerifier.ts`, `src/lib/verifier/compileWorkspace.ts`
- **Root Cause:**
  When `verifyAuditOutput` blocked an ungrounded `confirmed` LLM claim, it pushed a `downgraded_<id>` entry into `missingItems` whose `question` echoed the fabricated AI summary (e.g., `'Can you confirm if "5 responsive pages..." is required in scope?'`). Downstream, `collectMissingFlags` saw that bucket was already present in `missingItems` and skipped the neutral Universal Pillar question (`pillar_deliverables_pages`).
- **Fix:**
  - Keep intercepted hallucinations logged in `interceptedHallucinations` and tracked in `missingItems` (with `id: "downgraded_<id>"`) for transparency, without generating client-facing questions from fabricated AI assumptions (`question: ""` on `downgraded_*` flags and skipped by `buildGapMergedQuestions`).
  - Exclude `downgraded_*` flags from the bucket-suppression check in `collectMissingFlags` so the neutral Universal Pillar / Domain Probe question always owns the gap.

---

## Bug 2 (Medium): Premature `checkKeywords` Matching & `coveredBucketsByProbes` Suppression
- **Where:** `src/lib/playbooks/definitions.ts`, `src/lib/verifier/compileWorkspace.ts`, `src/lib/verifier/fallbackAudit.ts`
- **Root Cause:**
  1. `ecom_catalog_photos` included `"sku"` / `"skus"` in `checkKeywords`, causing inputs like `"120 SKUs"` to mark the entire probe covered even though product photo, price, and description ownership remained unknown.
  2. `fallbackAudit.ts` added `probe.bucket` to `coveredBucketsByProbes` even when a probe was skipped as covered, risking suppression of `pillar_responsibilities_content`.
  3. `ecom_platform` still asked `"Do you prefer Shopify/WooCommerce..."` in fallback mode when `"Shopify"` appeared in the text without a numeric regex anchor.
- **Fix:**
  - Narrow `ecom_catalog_photos.checkKeywords` strictly to asset/copy ownership cues (`product photos`, `descriptions`, `catalog supplied`, `csv`).
  - Only mark `coveredBucketsByProbes.add(probe.bucket)` in `fallbackAudit.ts` when a missing probe flag is actually emitted.
  - Extract a shared `isProbeAddressed(probe, confirmedItems, submittedText)` helper in `compileWorkspace.ts` (reused by `fallbackAudit.ts`) that also recognizes explicit un-negated platform tools (`shopify`, `woocommerce`, `magento`, `webflow`, `wordpress`) for platform-preference probes (`ecom_platform`).

---

## Bug 3 (Low-Medium): Same-Bucket Unclear Smells Did Not Merge Onto `P0` Contradiction Questions
- **Where:** `src/lib/verifier/compileWorkspace.ts` (`buildGapMergedQuestions`)
- **Root Cause:**
  The same-bucket fallback merge only attached `unclear` smell items to existing `missing` or `llm_draft` `P0` questions, omitting `contradiction` questions. On briefs containing both a timeline contradiction and `"ASAP"`, two separate `P0` `dates_timeline` questions were emitted.
- **Fix:**
  Include `item.sourceKind === "contradiction"` in the same-bucket merge rule and prevent `collectMissingFlags` from emitting a redundant `UniversalPillar` flag when a verified contradiction already covers that bucket.

---

## Gap 4 (Low): Asymmetric Bucket-Smell Handling Between Fallback and Compiler
- **Where:** `src/lib/verifier/compileWorkspace.ts` (`collectMissingFlags`) vs. `src/lib/verifier/fallbackAudit.ts`
- **Root Cause:**
  `fallbackAudit.ts` treated a Universal Pillar bucket as unresolved if an ambiguity smell existed alongside a confirmed anchor (e.g., `"40 products"` + `"premium"` in `deliverables_pages`), whereas `compileWorkspace.ts` suppressed the Universal Pillar whenever any confirmed item existed in that bucket.
- **Fix:**
  Align `compileWorkspace.ts` (`collectMissingFlags`) with `fallbackAudit.ts` by checking both `confirmedBuckets` and `unclearBuckets` (alongside verified contradictions) when deciding whether a Universal Pillar is satisfied.

---

# Pre-Step-4 Full-System Deep Dive — Newly Discovered Bugs & Gaps (Open)

The following issues were found during a cross-stage deep dive across Steps 0–3 (`normalizeInput`, `piiScrubber`, `preScanner`, `playbooks`, `llm`, `quoteVerifier`, `compileWorkspace`, `fallbackAudit`) prior to building Step 4 (`/api/audit`).

---

## Bug 5 (High): Typographic / Smart Apostrophes (`’`) Break Negation & Quote Matching
- **Where:** `src/lib/scanner/preScanner.ts` (`CLAUSE_NEGATION_CUE_RE`), `src/lib/playbooks/retriever.ts` (`CLAUSE_NEGATION_CUE_RE`), `src/lib/verifier/quoteVerifier.ts` (`buildNormalizedIndexMap`, `normalizeQueryText`)
- **Observed Evidence:**
  On iOS/macOS-style input `'We don\u2019t need booking or e-commerce, it\u2019s just a company website with contact form. Client\u2019s copy.'`:
  1. `preScanner` failed to recognize `don’t` and flagged `"booking"` as `hidden_complexity`.
  2. `retriever` failed to recognize `don’t` and misclassified the brief as `web_ecommerce` (`0.78`, `negatedSignals: []`) instead of `web_marketing`.
  3. `quoteVerifier` failed to match `"Client's copy"` against `"Client’s copy"` (`0` confirmed items).
- **Planned Fix:**
  - Accept both ASCII `'` and Unicode curly `’` (`['’]`) across contraction negation patterns in `preScanner.ts` and `retriever.ts`.
  - Normalize typographic apostrophes/quotes (`’`/`‘` → `'`, `“`/`”` → `"`) inside `quoteVerifier.ts` normalization while preserving verbatim substring slicing from `submittedText`.

---

## Bug 6 (High): Orphan Draft Questions & Tab 2 Slot Leakage From Blocked Hallucinations
- **Where:** `src/lib/verifier/compileWorkspace.ts` (`buildGapMergedQuestions`, `buildBriefSections`), `src/lib/verifier/quoteVerifier.ts`
- **Observed Evidence:**
  1. When an LLM hallucinated item `fake_m` (`"Shiprocket sync"`) AND emitted `questions: [{ id: "q_fake", linked_item_ids: ["fake_m"], question: "Which Shiprocket plan do you use?" }]`, Stage 5 blocked `fake_m`, yet Stage 6 dropped `fake_m` from `linkedIds` and **still emitted `"Which Shiprocket plan do you use?"` into `clientQuestions`**.
  2. On `gc_03_negated_shop_marketing` (`"NOT a shop, no e-commerce, without checkout"`), blocked hallucination `downgraded_m2` (`"Stripe checkout flow"`) still generated an `auditCards` missing entry and leaked `{ label: "Stripe checkout flow", value: "To be confirmed" }` into Tab 2 `EditableBrief` (`briefSections`).
- **Planned Fix:**
  - In `buildGapMergedQuestions`, discard any `draftQuestion` whose `linked_item_ids` was non-empty if zero of its linked IDs survived Stage 5 verification (`linkedIds.length === 0`).
  - Keep intercepted hallucinations strictly in `interceptedHallucinations` (for the transparency audit log) rather than injecting fabricated AI labels as `"To be confirmed"` slots inside Tab 2 `briefSections`.

---

## Bug 7 (Medium): `extractJsonObjectText` Fails on Prose-Wrapped Fenced JSON With Braces
- **Where:** `src/lib/llm/schema.ts` (`extractJsonObjectText`)
- **Observed Evidence:**
  On `'Here is JSON:\n```json\n{"items":[],"contradictions":[],"missing":[],"questions":[]}\n```\nNote: {ignore}'`, `parseRawAuditJson` failed (`stage: "json_parse"`) because `^```...```$` required fences to start/end the whole string, causing `indexOf("{")`..`lastIndexOf("}")` to include `Note: {ignore}`.
- **Planned Fix:**
  Match embedded fenced code blocks (`/```(?:json)?\s*([\s\S]*?)\s*```/i`) first (unanchored) and extract balanced JSON object boundaries before parsing.

---

## Bug 8 (Medium): Stateless JSON Repair Retry Loses `<untrusted_client_request>` Context
- **Where:** `src/lib/llm/geminiAuditor.ts` (`runGeminiAudit`), `src/lib/llm/prompt.ts` (`buildJsonRepairPrompt`)
- **Root Cause:**
  On Attempt 2 (repair retry), `geminiAuditor.ts` sends only `contents: repairPrompt` (`malformedOutput.slice(0, 6000)` + validation error), omitting the original `userPrompt`. If Attempt 1 returned non-JSON prose or truncated output, Attempt 2 has no access to `<untrusted_client_request>` to recover verbatim `source_quote`s.
- **Planned Fix:**
  Pass multi-turn `contents` (`userPrompt` → `firstResponseText` → `repairPrompt`) or embed the original `<untrusted_client_request>` block in the repair call.

---

## Gap 9 (Medium): Pass 2 Literal-Noun LLM Context Filter Overwritten by Stage 5 Merge
- **Where:** `src/lib/verifier/quoteVerifier.ts` (lines 440–464), `src/lib/llm/schema.ts`, `src/lib/llm/prompt.ts`
- **Root Cause:**
  `prompt.ts` instructs Gemini to ignore literal business nouns (e.g., `"clean"` in `"clean beauty"` or `"simple"` in `"simple syrup"`), matching the 2-Pass Hybrid Scanner spec. However, if Gemini intentionally omits a literal noun from `items[]`, Stage 5's `preScan.smells` recovery loop unconditionally re-injects every omitted smell back into `unclearItems` (`origin: "prescan_smell"`).
- **Planned Fix:**
  Support optional `dismissed_smell_ids?: string[]` in `RawAuditOutput` / `RawAuditOutputSchema` so Stage 4 can explicitly dismiss literal-noun regex false positives while Stage 5 still recovers genuinely missed smells. (Also ensure Round 3 `restoreWorkspacePii` offset remapping is implemented before wiring frontend PII scrub mode.)

