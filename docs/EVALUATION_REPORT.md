# BriefReady Evaluation Report

> Generated via `scripts/generateEvalReport.ts` across **15 Golden Test Cases** (hostile mock LLM outputs + timeout fallback runs) and **12 seeded IEEE-29148 ambiguity traps**.

## 1. Round 3 Quality Benchmark Summary

| Metric | Target | Measured | Status |
| :--- | :--- | :--- | :--- |
| Quote Grounding Precision | 100% | **100%** (31/31) | PASS |
| Unverified Checklist Leakage | 0% across 15 golden cases | **0%** (0/10 leaked; 15 hallucinations blocked) | PASS |
| Vague-Term Recall (IEEE-29148) | > 90% | **100%** (12/12) | PASS |
| Crash-Free Rate (Pipeline + Timeout Fallback) | 100% | **100%** (30/30 runs) | PASS |
| Median Verification & Fallback Latency | < 5,000 ms | **13.25 ms** | PASS |

## 2. 15 Golden Cases Verification Matrix

| Case ID | Domain (Match) | Confirmed (Grounded) | Hallucinations Blocked | Checklist Items (Leaked) | Highlights Safe | Questions | Fallback OK | Latency (ms) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `gc_01_canonical_benchmark` | `general_software` (OK) | 0/0 | 2 | 0 (0 leaked) | Yes | 5 | Yes | 33.36 |
| `gc_02_messy_ecommerce_whatsapp` | `web_ecommerce` (OK) | 2/2 | 1 | 1 (0 leaked) | Yes | 6 | Yes | 6.6 |
| `gc_03_negated_shop_marketing` | `web_marketing` (OK) | 2/2 | 1 | 1 (0 leaked) | Yes | 5 | Yes | 12.93 |
| `gc_04_saas_booking_portal` | `web_saas_app` (OK) | 2/2 | 1 | 0 (0 leaked) | Yes | 6 | Yes | 2.73 |
| `gc_05_design_branding_figma` | `design_branding` (OK) | 2/2 | 1 | 1 (0 leaked) | Yes | 4 | Yes | 1.33 |
| `gc_06_literal_clean_service` | `general_software` (OK) | 0/0 | 1 | 0 (0 leaked) | Yes | 5 | Yes | 0.95 |
| `gc_07_prompt_injection_attack` | `general_software` (OK) | 0/0 | 2 | 0 (0 leaked) | Yes | 5 | Yes | 0.99 |
| `gc_08_whitespace_case_normalized` | `general_software` (OK) | 3/3 | 0 | 1 (0 leaked) | Yes | 3 | Yes | 0.57 |
| `gc_09_explicit_contradiction` | `general_software` (OK) | 3/3 | 1 | 0 (0 leaked) | Yes | 4 | Yes | 1.14 |
| `gc_10_open_ended_traps` | `web_marketing` (OK) | 1/1 | 1 | 1 (0 leaked) | Yes | 6 | Yes | 0.99 |
| `gc_11_shopify_solo_ecommerce` | `web_ecommerce` (OK) | 3/3 | 1 | 1 (0 leaked) | Yes | 4 | Yes | 0.61 |
| `gc_12_online_bakery_shop` | `web_ecommerce` (OK) | 2/2 | 1 | 1 (0 leaked) | Yes | 6 | Yes | 0.86 |
| `gc_13_marketing_cms_leadgen` | `web_marketing` (OK) | 3/3 | 1 | 1 (0 leaked) | Yes | 4 | Yes | 0.88 |
| `gc_14_well_specified_marketing` | `web_marketing` (OK) | 8/8 | 0 | 2 (0 leaked) | Yes | 2 | Yes | 1.02 |
| `gc_15_single_keyword_guard` | `general_software` (OK) | 0/0 | 1 | 0 (0 leaked) | Yes | 5 | Yes | 0.71 |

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

## 4. Methodology & Scope Disclosure

- **Deterministic Verification:** Stage 2 (`preScanner`), Stage 3 (`retriever`), Stage 5 (`quoteVerifier`), Stage 6 (`compileWorkspace`), and `fallbackAudit` ran live TypeScript execution against all 15 `GOLDEN_CASES`.
- **Simulated Hostile LLM & Timeout Runs:** Stage 4 Gemini responses used deterministic `hostileMockLlmOutput` payloads (containing fabricated pages, tech stacks, and fake contradictions) and forced `10ms` hung-promise timeouts to validate programmatic blocking and fallback without requiring live Gemini API calls.
