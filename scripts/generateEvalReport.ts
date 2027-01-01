import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { executeAuditPipeline } from "@/lib/auditPipeline";
import { normalizeInput } from "@/lib/normalizeInput";
import { retrievePlaybook } from "@/lib/playbooks/retriever";
import { runPreScan } from "@/lib/scanner/preScanner";
import { compileWorkspace } from "@/lib/verifier/compileWorkspace";
import { verifyAuditOutput } from "@/lib/verifier/quoteVerifier";
import { MAX_PRIMARY_QUESTIONS } from "@/types/briefready";
import { GOLDEN_CASES } from "../tests/goldenCases";

interface CaseEvalRow {
  id: string;
  name: string;
  domainMatch: boolean;
  selectedDomain: string;
  confirmedCount: number;
  groundedConfirmedCount: number;
  blockedHallucinations: number;
  checklistCount: number;
  leakedChecklistItems: number;
  leakedQuestionItems: number;
  nonOverlappingHighlights: boolean;
  questionCount: number;
  latencyMs: number;
  fallbackCrashFree: boolean;
}

const IEEE_29148_TRAPS: ReadonlyArray<{
  category: string;
  text: string;
  expectedQuote: string;
}> = [
  { category: "vague_adjective", text: "Build a modern website.", expectedQuote: "modern" },
  { category: "vague_adjective", text: "Keep the layout simple.", expectedQuote: "simple" },
  { category: "vague_adjective", text: "We want a premium look.", expectedQuote: "premium" },
  { category: "elastic_deadline", text: "Deliver it quickly please.", expectedQuote: "quickly" },
  { category: "elastic_deadline", text: "Need the store live ASAP.", expectedQuote: "ASAP" },
  { category: "elastic_deadline", text: "Launch soon if possible.", expectedQuote: "soon" },
  { category: "open_ended_trap", text: "Include a few extra pages.", expectedQuote: "a few" },
  { category: "open_ended_trap", text: "Add gallery, testimonials, etc.", expectedQuote: "etc." },
  { category: "open_ended_trap", text: "Roughly 10 pages maybe.", expectedQuote: "roughly" },
  { category: "hidden_complexity", text: "Users need appointment booking.", expectedQuote: "booking" },
  { category: "hidden_complexity", text: "Also handle SEO and analytics.", expectedQuote: "SEO" },
  { category: "hidden_complexity", text: "Accept UPI checkout.", expectedQuote: "UPI" },
];

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid] ?? 0;
  }
  const left = sorted[mid - 1] ?? 0;
  const right = sorted[mid] ?? 0;
  return (left + right) / 2;
}

async function runEvaluation(): Promise<void> {
  const rows: CaseEvalRow[] = [];
  const latencies: number[] = [];

  let totalConfirmed = 0;
  let totalGroundedConfirmed = 0;
  let totalChecklistItems = 0;
  let totalLeakedChecklistItems = 0;
  let totalBlockedHallucinations = 0;
  let totalRuns = 0;
  let crashFreeRuns = 0;

  for (const gc of GOLDEN_CASES) {
    const start = performance.now();
    totalRuns += 1;

    const norm = normalizeInput(gc.rawText);
    const preScan = runPreScan(norm.normalizedText);
    const playbook = retrievePlaybook(norm.normalizedText);
    const verified = verifyAuditOutput(
      norm.normalizedText,
      gc.hostileMockLlmOutput,
      preScan,
    );
    const workspace = compileWorkspace(norm.normalizedText, verified, playbook);

    const hostDuration = performance.now() - start;
    latencies.push(hostDuration);
    crashFreeRuns += 1;

    const groundedConfirmed = verified.confirmedItems.filter(
      (item) =>
        norm.normalizedText.slice(item.span.start, item.span.end) ===
        item.verifiedQuote,
    ).length;

    totalConfirmed += verified.confirmedItems.length;
    totalGroundedConfirmed += groundedConfirmed;
    totalBlockedHallucinations += verified.stats.blockedHallucinationsCount;

    let leakedChecklist = 0;
    for (const chk of workspace.deliverablesChecklist) {
      totalChecklistItems += 1;
      const validSlice =
        chk.provenance === "confirmed_quote" &&
        chk.span !== undefined &&
        norm.normalizedText.slice(chk.span.start, chk.span.end) === chk.sourceQuote;
      const matchesForbidden = gc.forbiddenHallucinatedTerms.some((term) =>
        `${chk.text} ${chk.sourceQuote ?? ""}`
          .toLowerCase()
          .includes(term.toLowerCase()),
      );
      if (!validSlice || matchesForbidden) {
        leakedChecklist += 1;
      }
    }
    totalLeakedChecklistItems += leakedChecklist;

    const questionsText = [
      ...workspace.clientQuestions,
      ...workspace.overflowQuestions,
    ]
      .map((q) => q.question.toLowerCase())
      .join(" ");
    const leakedQuestions = gc.forbiddenHallucinatedTerms.filter((term) =>
      questionsText.includes(term.toLowerCase()),
    ).length;

    const nonOverlappingHighlights = workspace.highlights.every((hl, idx) => {
      const sliceOk = norm.normalizedText.slice(hl.start, hl.end) === hl.quote;
      const orderOk =
        idx === 0 || (workspace.highlights[idx - 1]?.end ?? 0) <= hl.start;
      return sliceOk && orderOk;
    });

    // Also evaluate full pipeline fallback & timeout degradation path per case.
    totalRuns += 1;
    let fallbackOk = false;
    try {
      const fbStart = performance.now();
      const fbRes = await executeAuditPipeline(
        { rawText: gc.rawText, mode: "auto" },
        {
          timeoutMs: 10,
          geminiClient: {
            generateContent: () => new Promise(() => {}),
          },
        },
      );
      latencies.push(performance.now() - fbStart);
      fallbackOk =
        fbRes.transparency.executionMode === "fallback" &&
        fbRes.workspace.briefSections.length === 6 &&
        fbRes.workspace.clientQuestions.length <= MAX_PRIMARY_QUESTIONS;
      if (fallbackOk) {
        crashFreeRuns += 1;
      }
    } catch {
      fallbackOk = false;
    }

    rows.push({
      id: gc.id,
      name: gc.name,
      domainMatch:
        playbook.selectedDomain === gc.expectedDomain &&
        playbook.tier2Activated === gc.expectedTier2Activated,
      selectedDomain: playbook.selectedDomain,
      confirmedCount: verified.confirmedItems.length,
      groundedConfirmedCount: groundedConfirmed,
      blockedHallucinations: verified.stats.blockedHallucinationsCount,
      checklistCount: workspace.deliverablesChecklist.length,
      leakedChecklistItems: leakedChecklist,
      leakedQuestionItems: leakedQuestions,
      nonOverlappingHighlights,
      questionCount: workspace.clientQuestions.length,
      latencyMs: Math.round(hostDuration * 100) / 100,
      fallbackCrashFree: fallbackOk,
    });
  }

  let trapHits = 0;
  const trapResults = IEEE_29148_TRAPS.map((trap) => {
    const scan = runPreScan(trap.text);
    const hit = scan.smells.some(
      (s) => s.quote.toLowerCase() === trap.expectedQuote.toLowerCase(),
    );
    if (hit) trapHits += 1;
    return { ...trap, hit };
  });

  const groundingPrecisionPct =
    totalConfirmed === 0
      ? 100
      : Math.round((totalGroundedConfirmed / totalConfirmed) * 10_000) / 100;
  const checklistLeakagePct =
    totalChecklistItems === 0
      ? 0
      : Math.round((totalLeakedChecklistItems / totalChecklistItems) * 10_000) /
        100;
  const vagueRecallPct =
    Math.round((trapHits / IEEE_29148_TRAPS.length) * 10_000) / 100;
  const crashFreePct =
    Math.round((crashFreeRuns / Math.max(1, totalRuns)) * 10_000) / 100;
  const medianLatencyMs = Math.round(computeMedian(latencies) * 100) / 100;

  const allTargetsMet =
    groundingPrecisionPct === 100 &&
    checklistLeakagePct === 0 &&
    vagueRecallPct > 90 &&
    crashFreePct === 100 &&
    medianLatencyMs < 5000 &&
    rows.every(
      (r) =>
        r.domainMatch &&
        r.nonOverlappingHighlights &&
        r.leakedQuestionItems === 0 &&
        r.fallbackCrashFree,
    );

  const totalChecklistLeakedLabel = `${totalLeakedChecklistItems}/${totalChecklistItems} leaked; ${totalBlockedHallucinations} hallucinations blocked`;
  const generatedAt = new Date().toISOString();
  const totalQuestionsShown = rows.reduce((sum, r) => sum + r.questionCount, 0);
  const allDomainsMatched = rows.every((r) => r.domainMatch);
  const allHighlightsSafe = rows.every((r) => r.nonOverlappingHighlights);
  const allFallbacksOk = rows.every((r) => r.fallbackCrashFree);
  const totalLeakedQuestions = rows.reduce((sum, r) => sum + r.leakedQuestionItems, 0);

  const reportLines: string[] = [
    "# BriefReady Evaluation Report",
    "",
    `> Generated via \`npm run eval:report\` (\`scripts/generateEvalReport.ts\`) on \`${generatedAt}\` (Node \`${process.version}\`) across **${GOLDEN_CASES.length} Golden Test Cases** (hostile mock LLM outputs + forced \`10 ms\` timeout fallback runs) and **${IEEE_29148_TRAPS.length} seeded IEEE-29148 ambiguity traps**.`,
    "",
    "## 1. Quality Benchmark Summary (Round 2 MVP vs. Round 3 Targets)",
    "",
    "| Metric | Target | Measured | Status |",
    "| :--- | :--- | :--- | :---: |",
    `| Quote Grounding Precision | 100% | **${groundingPrecisionPct}%** (${totalGroundedConfirmed}/${totalConfirmed}) | ${groundingPrecisionPct === 100 ? "PASS" : "FAIL"} |`,
    `| Unverified Checklist Leakage | 0% across ${GOLDEN_CASES.length} golden cases | **${checklistLeakagePct}%** (${totalChecklistLeakedLabel}) | ${checklistLeakagePct === 0 ? "PASS" : "FAIL"} |`,
    `| Vague-Term Recall (IEEE-29148) | > 90% | **${vagueRecallPct}%** (${trapHits}/${IEEE_29148_TRAPS.length}) | ${vagueRecallPct > 90 ? "PASS" : "FAIL"} |`,
    `| Crash-Free Rate (Pipeline + Timeout Fallback) | 100% | **${crashFreePct}%** (${crashFreeRuns}/${totalRuns} runs) | ${crashFreePct === 100 ? "PASS" : "FAIL"} |`,
    `| Median Verification & Fallback Latency | < 5,000 ms | **${medianLatencyMs} ms** | ${medianLatencyMs < 5000 ? "PASS" : "FAIL"} |`,
    `| Domain Routing Accuracy | 100% | **${rows.filter((r) => r.domainMatch).length}/${rows.length}** | ${allDomainsMatched ? "PASS" : "FAIL"} |`,
    `| Forbidden Terms Leaked into Questions | 0 | **${totalLeakedQuestions}** | ${totalLeakedQuestions === 0 ? "PASS" : "FAIL"} |`,
    `| Non-Overlapping Highlight Invariant | 100% | **${rows.filter((r) => r.nonOverlappingHighlights).length}/${rows.length}** | ${allHighlightsSafe ? "PASS" : "FAIL"} |`,
    "",
    "## 2. 15 Golden Cases Verification Matrix",
    "",
    "| Case ID | Domain (Match) | Confirmed (Grounded) | Hallucinations Blocked | Checklist Items (Leaked) | Questions (Leaked) | Highlights Safe | Fallback OK | Latency (ms) |",
    "| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |",
    ...rows.map(
      (r) =>
        `| \`${r.id}\` | \`${r.selectedDomain}\` (${r.domainMatch ? "OK" : "MISMATCH"}) | ${r.groundedConfirmedCount}/${r.confirmedCount} | ${r.blockedHallucinations} | ${r.checklistCount} (${r.leakedChecklistItems} leaked) | ${r.questionCount} (${r.leakedQuestionItems} leaked) | ${r.nonOverlappingHighlights ? "Yes" : "No"} | ${r.fallbackCrashFree ? "Yes" : "No"} | ${r.latencyMs} |`,
    ),
    `| **Total / Summary** | **${rows.filter((r) => r.domainMatch).length}/${rows.length} OK** | **${totalGroundedConfirmed}/${totalConfirmed}** | **${totalBlockedHallucinations}** | **${totalChecklistItems} (${totalLeakedChecklistItems} leaked)** | **${totalQuestionsShown} (${totalLeakedQuestions} leaked)** | **${allHighlightsSafe ? "Yes" : "No"}** | **${allFallbacksOk ? "Yes" : "No"}** | **${medianLatencyMs} ms (median)** |`,
    "",
    "## 3. Seeded IEEE-29148 Ambiguity Trap Recall",
    "",
    "| Category | Sample Input | Expected Token | Detected |",
    "| :--- | :--- | :--- | :---: |",
    ...trapResults.map(
      (t) =>
        `| \`${t.category}\` | ${t.text} | \`${t.expectedQuote}\` | ${t.hit ? "Yes" : "No"} |`,
    ),
    "",
    "## 4. Methodology, Scope Disclosure & Limitations",
    "",
    "- **Deterministic Verification Executed Live:** Stage 1 (`normalizeInput`), Stage 2 (`preScanner`), Stage 3 (`retriever`), Stage 5 (`quoteVerifier`), Stage 6 (`compileWorkspace`), and `fallbackAudit` ran live TypeScript execution against all 15 `GOLDEN_CASES` and 12 seeded IEEE-29148 traps.",
    "- **Simulated Hostile LLM & Timeout Runs:** Stage 4 Gemini responses used deterministic `hostileMockLlmOutput` payloads (containing fabricated pages, tech stacks, and fake contradictions) plus forced `10 ms` hung-promise timeouts to test programmatic blocking and fallback deterministically without external API calls.",
    "- **Not Covered by This Script:** This report does **not** measure live Gemini API accuracy, real-world network latency, or end-to-end UI rendering. Live Gemini evaluations across 30+ anonymized real client briefs and `DISCLOSURES.md` are planned for Round 3.",
    "- **Reproduce:** Run `npm run eval:report` to regenerate Sections 1–3 from live code.",
  ];

  const outDir = path.resolve(process.cwd(), "docs");
  mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, "EVALUATION_REPORT.md");
  writeFileSync(outPath, `${reportLines.join("\n")}\n`, "utf8");

  console.log(
    `Evaluation report written to ${outPath} | Grounding=${groundingPrecisionPct}% | Leakage=${checklistLeakagePct}% | Recall=${vagueRecallPct}% | CrashFree=${crashFreePct}% | MedianLatency=${medianLatencyMs}ms | Status=${allTargetsMet ? "PASS" : "FAIL"}`,
  );

  if (!allTargetsMet) {
    process.exitCode = 1;
  }
}

runEvaluation().catch((err) => {
  console.error("Failed to generate evaluation report:", err);
  process.exitCode = 1;
});
