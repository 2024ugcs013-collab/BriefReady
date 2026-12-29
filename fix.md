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
