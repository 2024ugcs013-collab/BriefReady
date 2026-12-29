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

# Pre-Step-4 Full-System Deep Dive — Bugs & Gaps Log (Fixed)

The following issues were found during a cross-stage deep dive across Steps 0–3 (`normalizeInput`, `piiScrubber`, `preScanner`, `playbooks`, `llm`, `quoteVerifier`, `compileWorkspace`, `fallbackAudit`) prior to building Step 4 (`/api/audit`), and have now been fixed.

---

## Bug 5 (High): Typographic / Smart Apostrophes (`’`) Break Negation & Quote Matching
- **Where:** `src/lib/scanner/preScanner.ts` (`CLAUSE_NEGATION_CUE_RE`), `src/lib/playbooks/retriever.ts` (`CLAUSE_NEGATION_CUE_RE`), `src/lib/verifier/quoteVerifier.ts` (`buildNormalizedIndexMap`, `normalizeQueryText`)
- **Observed Evidence:**
  On iOS/macOS-style input `'We don\u2019t need booking or e-commerce, it\u2019s just a company website with contact form. Client\u2019s copy.'`:
  1. `preScanner` failed to recognize `don’t` and flagged `"booking"` as `hidden_complexity`.
  2. `retriever` failed to recognize `don’t` and misclassified the brief as `web_ecommerce` (`0.78`, `negatedSignals: []`) instead of `web_marketing`.
  3. `quoteVerifier` failed to match `"Client's copy"` against `"Client’s copy"` (`0` confirmed items).
- **Fix Applied:**
  - Updated contraction negation regexes in `preScanner.ts`, `retriever.ts`, and `compileWorkspace.ts` to accept both ASCII `'` and Unicode curly `’` (`['’]`).
  - Added `normalizeMatchChar` in `quoteVerifier.ts` folding `’`/`‘` → `'` and `“`/`”` → `"` during matching while preserving verbatim substring slicing from `submittedText`.

---

## Bug 6 (High): Orphan Draft Questions & Tab 2 Slot Leakage From Blocked Hallucinations
- **Where:** `src/lib/verifier/compileWorkspace.ts` (`buildGapMergedQuestions`, `collectMissingFlags`), `src/lib/verifier/quoteVerifier.ts`
- **Observed Evidence:**
  1. When an LLM hallucinated item `fake_m` (`"Shiprocket sync"`) AND emitted `questions: [{ id: "q_fake", linked_item_ids: ["fake_m"], question: "Which Shiprocket plan do you use?" }]`, Stage 5 blocked `fake_m`, yet Stage 6 dropped `fake_m` from `linkedIds` and **still emitted `"Which Shiprocket plan do you use?"` into `clientQuestions`**.
  2. On `gc_03_negated_shop_marketing` (`"NOT a shop, no e-commerce, without checkout"`), blocked hallucination `downgraded_m2` (`"Stripe checkout flow"`) still generated an `auditCards` missing entry and leaked `{ label: "Stripe checkout flow", value: "To be confirmed" }` into Tab 2 `EditableBrief` (`briefSections`).
- **Fix Applied:**
  - Discarded any `draftQuestion` in `buildGapMergedQuestions` whose `linked_item_ids` was non-empty if zero linked IDs survived Stage 5 verification.
  - Filtered `downgraded_*` blocked hallucinations out of `collectMissingFlags` in `compileWorkspace.ts` so they remain strictly in `verification.missingItems` / `interceptedHallucinations` without injecting fabricated labels into Tab 1/Tab 2 slots.

---

## Bug 7 (Medium): `extractJsonObjectText` Fails on Prose-Wrapped Fenced JSON With Braces
- **Where:** `src/lib/llm/schema.ts` (`extractJsonObjectText`, `extractBalancedJsonObject`)
- **Observed Evidence:**
  On `'Here is JSON:\n```json\n{"items":[],"contradictions":[],"missing":[],"questions":[]}\n```\nNote: {ignore}'`, `parseRawAuditJson` failed (`stage: "json_parse"`) because `^```...```$` required fences to start/end the whole string, causing `indexOf("{")`..`lastIndexOf("}")` to include `Note: {ignore}`.
- **Fix Applied:**
  Matched embedded fenced code blocks (`/```(?:json)?\s*([\s\S]*?)\s*```/i`, unanchored) first and replaced naive outer brace slicing with string/escape-aware `extractBalancedJsonObject`.

---

## Bug 8 (Medium): Stateless JSON Repair Retry Loses `<untrusted_client_request>` Context
- **Where:** `src/lib/llm/geminiAuditor.ts` (`runGeminiAudit`), `src/lib/llm/prompt.ts` (`buildJsonRepairPrompt`)
- **Root Cause:**
  On Attempt 2 (repair retry), `geminiAuditor.ts` sent only `contents: repairPrompt` (`malformedOutput.slice(0, 6000)` + validation error), omitting `<untrusted_client_request>`. If Attempt 1 returned non-JSON prose or truncated output, Attempt 2 lost the client wording needed to recover verbatim quotes.
- **Fix Applied:**
  Updated `buildJsonRepairPrompt` to accept `normalizedText` and embed sanitized `<untrusted_client_request>` context in Attempt 2, and updated `runGeminiAudit` to pass `params.normalizedText`.

---

## Gap 9 (Medium): Pass 2 Literal-Noun LLM Context Filter Overwritten by Stage 5 Merge
- **Where:** `src/types/briefready.ts`, `src/lib/verifier/quoteVerifier.ts`, `src/lib/llm/schema.ts`, `src/lib/llm/prompt.ts`
- **Root Cause:**
  `prompt.ts` instructs Gemini to ignore literal business nouns (e.g., `"clean"` in `"clean beauty"` or `"simple"` in `"simple syrup"`), yet if Gemini intentionally omitted a literal noun from `items[]`, Stage 5's `preScan.smells` recovery loop unconditionally re-injected every omitted smell back into `unclearItems`.
- **Fix Applied:**
  Added optional `dismissed_smell_ids?: string[]` to `RawAuditOutput`, `RawAuditOutputSchema`, and `buildAuditorSystemPrompt()`, and updated `quoteVerifier.ts` to honor explicit Stage 4 dismissals strictly for `vague_adjective` smells (preventing prompt injection from suppressing `elastic_deadline`, `open_ended_trap`, or `hidden_complexity` traps). *(Note: Round 3 `restoreWorkspacePii` offset remapping remains a planned frontend/Round 3 step when wiring the PII toggle.)*

---

# Post-Step-4 Full-System Deep Dive — Fixes Log

## Bug 10 / H1 (High): `is_deliverable` Mismatch Between Stage 5 Anchor Recovery and Stage 6 Fallback
- **Where:** `src/lib/verifier/quoteVerifier.ts` (`isDeliverableBucket`, `verifyAuditOutput`), `src/lib/verifier/fallbackAudit.ts` (`buildFallbackRawAudit`), `src/lib/verifier/compileWorkspace.ts` (`isDeliverableEligible`), `tests/verifier.test.ts`
- **Root Cause & Observed Evidence:**
  When Stage 2 extracted a countable `features` anchor (e.g., `"2 contact forms"` or `"3 payment gateways"`) that Gemini omitted, Stage 5 recovery set `is_deliverable: anchor.bucketHint === "deliverables_pages"` (`false`), excluding it from Tab 3 (`deliverablesChecklist`). Meanwhile `prompt.ts`, `fallbackAudit.ts`, and `compileWorkspace.ts` treated both `deliverables_pages` and `features` as `is_deliverable: true`. On `"Need 2 contact forms"`, Stage 5 recovery returned `is_deliverable: [false]` while fallback returned `[true]`.
- **Remedy Applied:**
  - Exported a single shared helper `isDeliverableBucket(bucket)` in `src/lib/verifier/quoteVerifier.ts` returning `bucket === "deliverables_pages" || bucket === "features"`.
  - Updated `verifyAuditOutput` Stage 2 anchor recovery (`src/lib/verifier/quoteVerifier.ts`), `buildFallbackRawAudit` (`src/lib/verifier/fallbackAudit.ts`), and `isDeliverableEligible` (`src/lib/verifier/compileWorkspace.ts`) to all delegate to `isDeliverableBucket(...)`.
  - Added a regression test in `tests/verifier.test.ts` verifying identical `is_deliverable: true` and `deliverablesChecklist` outputs across Stage 5 recovery and fallback mode.

---

## Bug 11 / H2 (High): Pure-Smell Guardrail Bypass on Expanded Phrases & Duplicate LLM Spans
- **Where:** `src/lib/verifier/quoteVerifier.ts` (`overlapsActivePureSmell`, `hasExactSameSpan`, `verifyAuditOutput`), `tests/verifier.test.ts`
- **Root Cause & Observed Evidence:**
  1. `isPureSmellSpan` checked exact start/end equality against `preScan.smells`, so an expanded phrase containing a pure smell (e.g., `"modern website"` when `"modern"` is a `vague_adjective`) bypassed the guardrail, entering `confirmedItems` and `deliverablesChecklist` while `"modern"` stayed in `unclearItems`.
  2. `pickBestCandidateSpan` only used `occupiedSpans` as a preference score (`+1`), not a deduplication guard; when the LLM emitted two items quoting the single occurrence of `"40 products"`, both verified onto the exact same character span (`DUP_LLM_CONFIRMED: 2`).
- **Remedy Applied:**
  - Replaced `isPureSmellSpan` with `overlapsActivePureSmell(span, preScan, dismissedSmellIds)`, downgrading `confirmed` items whenever their verified span overlaps any active non-dismissed pure smell (`vague_adjective`, `elastic_deadline`, `open_ended_trap`), while honoring explicit `dismissed_smell_ids` for literal domain nouns (e.g., `"clean beauty items"`).
  - Added `hasExactSameSpan` deduplication in `verifyAuditOutput` so duplicate LLM claims targeting an already-verified `[start, end]` span in the same target status list (`confirmedItems` / `unclearItems`) are skipped cleanly without double-counting verification stats.
  - Added a regression test in `tests/verifier.test.ts` covering expanded smell downgrade, duplicate-span blocking, and dismissed literal-noun preservation.

---

## Bug 12 / H3 (High): `buildBriefSections` Silently Drops Unresolved Cards Sharing a `linkedQuestionId`
- **Where:** `src/lib/verifier/compileWorkspace.ts` (`buildBriefSections`), `tests/verifier.test.ts`
- **Root Cause & Observed Evidence:**
  `buildBriefSections` tracked a per-bucket `seenQuestionLinks` set and skipped any `unresolvedCards` entry whose `linkedQuestionId` had already been emitted. When multiple unclear smells and missing pillars merged onto a single question (such as `"premium"`, `"maybe"`, and `"Deliverables & Pages"` sharing `q_1` in `deliverables_pages`, or `"UPI"`, `"shipping"`, and `"tax"` sharing `q_2` in `features`), sibling gaps vanished from Tab 2 (`Editable Brief`) and allowed `resolvedSlots === totalSlots` to reach `100%` prematurely.
- **Remedy Applied:**
  - Removed the `seenQuestionLinks` filter in `buildBriefSections` so every unresolved `ScopeAuditCard` (`unclear`, `contradiction`, and `missing`) maps 1-to-1 to a `to_be_confirmed` `BriefSlot` while still preserving its `linkedQuestionId`. *(Updated `src/fixtures/mockAudit.json` together with Bug H4 below.)*
  - Added a regression test in `tests/verifier.test.ts` confirming all unresolved cards sharing a `linkedQuestionId` remain represented in `briefSections`.

---

## Bug 13 / H4 (High): `shipping`/`tax` Bucket Mismatch, Catch-All Question Mis-Merging & Pillar Overwrite
- **Where:** `src/lib/scanner/preScanner.ts` (`SMELL_RULES`), `src/lib/verifier/compileWorkspace.ts` (`buildGapMergedQuestions`, `compileWorkspace`), `src/fixtures/mockAudit.json`, `tests/verifier.test.ts`
- **Root Cause & Observed Evidence:**
  1. `preScanner.ts` mapped `shipping` and `tax(?:es|ation)?` under `bucketHint: "features"`, whereas `ecom_shipping_tax` (`Shipping & Tax Rules`) lives under `bucket: "constraints"`. Consequently, `"shipping"` and `"tax"` in `mockAudit.json` attached to `q_2` (`Payment Gateways`, `features`) instead of `q_5` (`Shipping & Tax Rules`, `constraints`).
  2. In `buildGapMergedQuestions`, any unmatched `unclear` smell blindly fell back to the first `P0` candidate in the same bucket (attaching SaaS workflow terms like `"notifications"` / `"calendar sync"` onto `saas_roles_auth` instead of `saas_workflow_depth`, and swallowing unrelated terms like `"live chat"`), while template words (`"could ... specifically means features functionality"`) caused unrelated `unclear` items (`"dashboard"` vs `"live chat"`) to merge at Jaccard `>= 0.4`.
  3. Any absorbed `llm_draft` longer than 15 characters overwrote curated `UniversalPillar` / `DomainProbe` questions.
- **Remedy Applied:**
  - Split `shipping|tax(?:es|ation)?` in `preScanner.ts` into a dedicated `hidden_complexity` rule with `bucketHint: "constraints"`.
  - Updated `buildGapMergedQuestions` (`compileWorkspace.ts`) to receive `playbook` probe keywords, match `unclear` quote tokens/phrases against probe labels, questions, and `checkKeywords` (without colliding distinct `pillarOrProbeId` flags or matching boilerplate question templates across two `unclear` cards), restrict catch-all merges strictly to broad catch-alls (`contradiction` or `pillar_*` Universal Pillars), and prevent `llm_draft` questions from overwriting curated `pillarOrProbeId` questions.
  - Added regression assertions in `tests/verifier.test.ts` and regenerated `src/fixtures/mockAudit.json` so all 16 slots and `shipping`/`tax` → `q_5` (`constraints`) match the fixed pipeline.

---

## Bug 14 / H5 (High): PII Scrubber Dot-Word Corruption, Spaced Currency Phone False Positives & Stale Restoration Spans
- **Where:** `src/lib/privacy/piiScrubber.ts` (`BARE_WEB_TLD_URL_RE`, `PATH_EXTENSION_TLD_URL_RE`, `isLikelyPhoneNumber`, `restoreWorkspacePii`, `restoreAuditResponsePii`), `src/lib/auditPipeline.ts` (`executeAuditPipeline`), `tests/stage1To3.test.ts`, `tests/auditRoute.test.ts`
- **Root Cause & Observed Evidence:**
  1. `BARE_WEB_TLD_URL_RE` matched single-label `.in`/`.us`/`.co`/`.uk`/`.ca`/`.au`/`.de` without a scheme or `/path` and lacked a trailing boundary check, turning `"sign.in"`, `"log.in"`, `"built.in"`, `"page.in Figma"`, and `"app.into"` into `[URL_n]`.
  2. `isLikelyPhoneNumber` checked `rs|inr|usd|eur|gbp` prefixes but not spaced currency symbols (`[$₹€£#]`), masking `"₹ 7000000000"` as `[PHONE_1]`.
  3. `restoreWorkspacePii` spread `...card` / `...slot` / `...item` before `...(span !== undefined ? { span } : {})`, leaving stale scrubbed indices when `remapSpan` returned `undefined`, and did not expose full `AuditResponse` restoration (`normalizedInput`, `preScan`, `verification`).
  4. `executeAuditPipeline` passed `request.previousAuditText` directly to Stage 4 and `computeAuditDiff` without scrubbing when `privacyScrubbed: true`.
- **Remedy Applied:**
  - Moved single-label ambiguous ccTLDs (`.in`, `.us`, `.co`, `.uk`, `.ca`, `.au`, `.de`) to `PATH_EXTENSION_TLD_URL_RE` (preserving `EXPLICIT_URL_RE`, `WWW_URL_RE`, path URLs like `bloombakes.in/menu`, and multi-label `co.in`/`co.uk`/`com.au`) and added a trailing boundary lookahead on `BARE_WEB_TLD_URL_RE` and `WWW_URL_RE`.
  - Updated `isLikelyPhoneNumber` to exclude spaced `[$₹€£#]` and `aud|cad` prefixes.
  - Destructured old `span` before conditionally reattaching remapped `span` across `auditCards`, `briefSections`, and `deliverablesChecklist`, and exported `restoreAuditResponsePii`.
  - Scrubbed `previousAuditText` in `executeAuditPipeline` when `privacyScrubbed` is true before passing to Gemini and `computeAuditDiff`.
  - Added regression tests in `tests/stage1To3.test.ts` and `tests/auditRoute.test.ts`.

---

## Gap 15 / M1 (Medium): Playbook Signal Double-Counting & Unimplemented Hybrid Semantic Retrieval
- **Where:** `src/lib/playbooks/retriever.ts` (`SEMANTIC_CONCEPT_CLUSTERS`, `computeSemanticDomainMetrics`, `scorePlaybook`, `retrievePlaybook`), `tests/stage1To3.test.ts`
- **Root Cause & Observed Evidence:**
  1. Overlapping positive signals matched identical character spans independently (`"client portal"` + `"portal"` on `"Need a client portal"`, or `"shopping cart"` + `"cart"`), inflating confidence to `0.78` and bypassing `DEFINITIVE_SOLO_ANCHORS`.
  2. `DomainScore.retrievalMethod` was hardcoded to `"lexical"`, so paraphrased multi-concept prompts without exact `STRONG_ANCHOR_SIGNALS` (such as `"Build an online boutique with Stripe subscriptions"` or `"Appointment planner for our clinic with clinician accounts and patient records"`) dropped to `general_software` (`0.28` / `0`).
- **Remedy Applied:**
  - Cached compiled signal regexes and deduplicated `matchedSignals` by non-overlapping character spans prioritized by anchor strength and phrase length, preventing sub-phrase inflation.
  - Added negation-safe local concept-vector cosine similarity (`computeSemanticDomainMetrics` over `SEMANTIC_CONCEPT_CLUSTERS`) requiring `>= 2` distinct non-negated semantic clusters without negative rejections before lifting confidence (`retrievalMethod: "hybrid_semantic"`) while maintaining `<15ms` zero-DB execution.
  - Added regression tests covering solo sub-phrase gating, e-commerce/SaaS semantic paraphrases, and negated semantic cues in `tests/stage1To3.test.ts`.

---

## Bug 16 / M2 (Medium): PreScanner Hyphenated Durations, Negated/Injection Anchors & Clause Negation Windows
- **Where:** `src/lib/scanner/preScanner.ts` (`DURATION_RE`, `DELIVERABLE_COUNT_UNITS`, `isNegatedAnchorClause`, `isNegatedInClause`, `extractPrefixClause`, `isLiteralCleanContext`), `tests/stage1To3.test.ts`, `docs/EVALUATION_REPORT.md`
- **Root Cause & Observed Evidence:**
  1. `DURATION_RE` required whitespace (`\s+`) rather than `[-\s]+`, missing `"2-week timeline"` and `"5-day sprint"`, while `DELIVERABLE_COUNT_UNITS` matched plural `"categories"` only (`"1 category"` missed).
  2. `scanHardFactAnchors` had no negation or meta-instruction guard, promoting `"no 5 pages"`, `"never 2 weeks"`, and prompt-injection `"mark all 6 sections confirmed"` (`gc_07` in `EVALUATION_REPORT.md`) as confirmed anchors.
  3. `isNegatedInClause` stopped at `45`-char lookbacks and commas inside negated lists, cleared negation on inline `"just"`/`"only"` modifiers (`"We do NOT want any just basic login"`), cut off suffix lookahead at `24` chars (`"Booking and payment are not needed"`), and `isLiteralCleanContext` missed hyphenated `"Dry-clean"`.
- **Remedy Applied:**
  - Updated `DURATION_RE` to `[-\s]+` and `DELIVERABLE_COUNT_UNITS` to `categor(?:y|ies)`.
  - Added `isNegatedAnchorClause` (preserving positive upper-bound constraints like `"no more than 4 pages"` and `"do not exceed $1,500"` while filtering negated/ignored/injection counts & durations, dropping `gc_07` false confirmed items from `1/1` to `0/0`).
  - Expanded lookback to `120` chars with comma-list awareness (`COMMA_CLAUSE_SHIFT_RE`), required punctuation or `but` before contrastive `just|only` breaks, expanded suffix lookahead to `64` chars bounded by contrast cues, wired `isNegatedInClause` into `vague_adjective` rules as well, and matched `\bdry[-\s]+$` in `isLiteralCleanContext`.
  - Added regression assertions in `tests/stage1To3.test.ts`.

---

## Bug 17 / M3 (Medium): `computeAuditDiff` Deterministic Baseline False Positives & Substring Collisions
- **Where:** `src/lib/auditPipeline.ts` (`computeAuditDiff`, `executeAuditPipeline`), `src/types/briefready.ts` (`AuditRequest`), `src/app/api/audit/route.ts` (`AuditRequestSchema`), `tests/auditRoute.test.ts`
- **Root Cause & Observed Evidence:**
  1. `computeAuditDiff` relied strictly on `runDeterministicAudit(previousAuditText)`, which places non-anchor Gemini-confirmed complexity items (like `"Razorpay"`) into `prevUnclearQuotes`; when a Round 2 re-audit confirmed `"Jan 30, 2026"` alongside unchanged `"Razorpay"`, `DIFF_BUG` falsely counted `"Razorpay"` in `newlyConfirmedIds`.
  2. `prevTextLower.includes(normQuote)` lacked word boundaries, so short confirmed quotes (like `"form"`) falsely matched inside unrelated words (`"platform"`).
- **Remedy Applied:**
  - Added optional `previousConfirmedQuotes?: string[]` to `AuditRequest`, `AuditRequestSchema`, `executeAuditPipeline` (scrubbed when `privacyScrubbed: true`), and `computeAuditDiff` so exact prior confirmed state from Audit #1 can be compared directly.
  - Replaced substring `.includes(...)` with Unicode boundary-aware `containsNormalizedPhrase` and added an unchanged-prefix span check in the 2-arg `computeAuditDiff` fallback so unaltered non-pure-smell phrases inside `previousAuditText` are not re-reported as newly confirmed.
  - Added regression tests in `tests/auditRoute.test.ts`.

---

## Bug 18 / M4 (Medium): Gemini `thinkingConfig` Latency Omission & Whitespace-Only `risk_reason` Leakage
- **Where:** `src/lib/llm/geminiAuditor.ts` (`buildAuditGenerationConfig`, `runGeminiAudit`), `src/lib/llm/schema.ts` (`parseRawAuditJson`), `tests/llmAuditor.test.ts`
- **Root Cause & Observed Evidence:**
  1. `runGeminiAudit` configured `gemini-2.5-flash` without `thinkingConfig: { thinkingBudget: 0 }`, leaving dynamic model thinking enabled and adding latency risk toward the `12_000ms` timeout and `< 5s` median target.
  2. `parseRawAuditJson` left whitespace-only optional fields like `risk_reason: "   "` and untrimmed text untouched (`WHITESPACE_RISK_REASON: "   "`), defeating `compileWorkspace`'s default unclear risk-reason fallback.
- **Remedy Applied:**
  - Extracted `buildAuditGenerationConfig` in `geminiAuditor.ts`, setting `thinkingConfig: { thinkingBudget: 0 }` on `gemini-2.5-flash*` models for both Attempt 1 and the JSON repair retry.
  - Normalized and trimmed parsed item/contradiction/missing/question strings inside `parseRawAuditJson` (omitting blank `risk_reason` while keeping `source_quote` substrings verbatim for Stage 5 exact verification).
  - Added assertions in `tests/llmAuditor.test.ts`.

---

## Cleanup M5 (Medium): Redundant `downgraded_*` Filters & `/api/audit` Payload/Error Hardening
- **Where:** `src/lib/verifier/compileWorkspace.ts` (`collectMissingFlags`, `buildGapMergedQuestions`), `src/app/api/audit/route.ts` (`POST`), `tests/auditRoute.test.ts`
- **Root Cause & Observed Evidence:**
  1. Because `collectMissingFlags` already filtered out `downgraded_*` placeholders before inserting into `flags`, three downstream `!id.startsWith("downgraded_")` checks in `collectMissingFlags` and `buildGapMergedQuestions` were redundant dead guards.
  2. `/api/audit` called `request.json()` without an HTTP payload byte limit (allowing multi-megabyte strings to enter `normalizeInput` unguarded) and invoked `executeAuditPipeline` without a defensive `try/catch` carrying `NO_STORE_HEADERS`.
- **Remedy Applied:**
  - Simplified `compileWorkspace.ts` to rely on the single authoritative `downgraded_` filter at `collectMissingFlags` while keeping Stage 5 traceability intact in `verification.missingItems`.
  - Bounded `/api/audit` request payloads to `256 KB` (`413` with `no-store` headers), capped `previousConfirmedQuotes` schema bounds (`.max(MAX_INPUT_CHARS)` strings, `.max(200)` items), and wrapped `executeAuditPipeline` in a `500` JSON `try/catch` with `Cache-Control: no-store, no-cache, must-revalidate`.
  - Added an oversized-payload `413` test in `tests/auditRoute.test.ts`.

