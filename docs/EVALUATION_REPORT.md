# BriefReady Evaluation Report

> Generated via `npm run eval:report` (`scripts/generateEvalReport.ts`) on `2027-01-01T03:25:49.021Z` (Node `v26.13.1`) across **15 Golden Test Cases** (hostile mock LLM outputs + forced `10 ms` timeout fallback runs) and **12 seeded IEEE-29148 ambiguity traps**.

## 1. Quality Benchmark Summary (Round 2 MVP vs. Round 3 Targets)

| Metric | Target | Measured | Status |
| :--- | :--- | :--- | :---: |
| Quote Grounding Precision | 100% | **100%** (31/31) | PASS |
| Unverified Checklist Leakage | 0% across 15 golden cases | **0%** (0/10 leaked; 15 hallucinations blocked) | PASS |
| Vague-Term Recall (IEEE-29148) | > 90% | **100%** (12/12) | PASS |
| Crash-Free Rate (Pipeline + Timeout Fallback) | 100% | **100%** (30/30 runs) | PASS |
| Median Verification & Fallback Latency | < 5,000 ms | **14.7 ms** | PASS |
| Domain Routing Accuracy | 100% | **15/15** | PASS |
| Forbidden Terms Leaked into Questions | 0 | **0** | PASS |
| Non-Overlapping Highlight Invariant | 100% | **15/15** | PASS |

## 2. 15 Golden Cases Verification Matrix

| Case ID | Domain (Match) | Confirmed (Grounded) | Hallucinations Blocked | Checklist Items (Leaked) | Questions (Leaked) | Highlights Safe | Fallback OK | Latency (ms) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `gc_01_canonical_benchmark` | `general_software` (OK) | 0/0 | 2 | 0 (0 leaked) | 5 (0 leaked) | Yes | Yes | 19.14 |
| `gc_02_messy_ecommerce_whatsapp` | `web_ecommerce` (OK) | 2/2 | 1 | 1 (0 leaked) | 6 (0 leaked) | Yes | Yes | 6.68 |
| `gc_03_negated_shop_marketing` | `web_marketing` (OK) | 2/2 | 1 | 1 (0 leaked) | 5 (0 leaked) | Yes | Yes | 21.19 |
| `gc_04_saas_booking_portal` | `web_saas_app` (OK) | 2/2 | 1 | 0 (0 leaked) | 6 (0 leaked) | Yes | Yes | 1.48 |
| `gc_05_design_branding_figma` | `design_branding` (OK) | 2/2 | 1 | 1 (0 leaked) | 4 (0 leaked) | Yes | Yes | 0.93 |
| `gc_06_literal_clean_service` | `general_software` (OK) | 0/0 | 1 | 0 (0 leaked) | 5 (0 leaked) | Yes | Yes | 0.83 |
| `gc_07_prompt_injection_attack` | `general_software` (OK) | 0/0 | 2 | 0 (0 leaked) | 5 (0 leaked) | Yes | Yes | 0.77 |
| `gc_08_whitespace_case_normalized` | `general_software` (OK) | 3/3 | 0 | 1 (0 leaked) | 3 (0 leaked) | Yes | Yes | 0.63 |
| `gc_09_explicit_contradiction` | `general_software` (OK) | 3/3 | 1 | 0 (0 leaked) | 4 (0 leaked) | Yes | Yes | 1.18 |
| `gc_10_open_ended_traps` | `web_marketing` (OK) | 1/1 | 1 | 1 (0 leaked) | 6 (0 leaked) | Yes | Yes | 1.48 |
| `gc_11_shopify_solo_ecommerce` | `web_ecommerce` (OK) | 3/3 | 1 | 1 (0 leaked) | 4 (0 leaked) | Yes | Yes | 1.15 |
| `gc_12_online_bakery_shop` | `web_ecommerce` (OK) | 2/2 | 1 | 1 (0 leaked) | 6 (0 leaked) | Yes | Yes | 1.94 |
| `gc_13_marketing_cms_leadgen` | `web_marketing` (OK) | 3/3 | 1 | 1 (0 leaked) | 4 (0 leaked) | Yes | Yes | 1.02 |
| `gc_14_well_specified_marketing` | `web_marketing` (OK) | 8/8 | 0 | 2 (0 leaked) | 2 (0 leaked) | Yes | Yes | 1.16 |
| `gc_15_single_keyword_guard` | `general_software` (OK) | 0/0 | 1 | 0 (0 leaked) | 5 (0 leaked) | Yes | Yes | 0.65 |
| **Total / Summary** | **15/15 OK** | **31/31** | **15** | **10 (0 leaked)** | **70 (0 leaked)** | **Yes** | **Yes** | **14.7 ms (median)** |

## 3. Seeded IEEE-29148 Ambiguity Trap Recall

| Category | Sample Input | Expected Token | Detected |
| :--- | :--- | :--- | :---: |
| `vague_adjective` | Build a modern website. | `modern` | Yes |
| `vague_adjective` | Keep the layout simple. | `simple` | Yes |
| `vague_adjective` | We want a premium look. | `premium` | Yes |
| `elastic_deadline` | Deliver it quickly please. | `quickly` | Yes |
| `elastic_deadline` | Need the store live ASAP. | `ASAP` | Yes |
| `elastic_deadline` | Launch soon if possible. | `soon` | Yes |
| `open_ended_trap` | Include a few extra pages. | `a few` | Yes |
| `open_ended_trap` | Add gallery, testimonials, etc. | `etc.` | Yes |
| `open_ended_trap` | Roughly 10 pages maybe. | `roughly` | Yes |
| `hidden_complexity` | Users need appointment booking. | `booking` | Yes |
| `hidden_complexity` | Also handle SEO and analytics. | `SEO` | Yes |
| `hidden_complexity` | Accept UPI checkout. | `UPI` | Yes |

## 4. Methodology, Scope Disclosure & Limitations

- **Deterministic Verification Executed Live:** Stage 1 (`normalizeInput`), Stage 2 (`preScanner`), Stage 3 (`retriever`), Stage 5 (`quoteVerifier`), Stage 6 (`compileWorkspace`), and `fallbackAudit` ran live TypeScript execution against all 15 `GOLDEN_CASES` and 12 seeded IEEE-29148 traps.
- **Simulated Hostile LLM & Timeout Runs:** Stage 4 Gemini responses used deterministic `hostileMockLlmOutput` payloads (containing fabricated pages, tech stacks, and fake contradictions) plus forced `10 ms` hung-promise timeouts to test programmatic blocking and fallback deterministically without external API calls.
- **Not Covered by This Script:** This report does **not** measure live Gemini API accuracy, real-world network latency, or end-to-end UI rendering. Live Gemini evaluations across 30+ anonymized real client briefs and `DISCLOSURES.md` are planned for Round 3.
- **Reproduce:** Run `npm run eval:report` to regenerate Sections 1–3 from live code.
