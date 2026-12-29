import {
  runGeminiAudit,
  type GeminiGenerateClient,
} from "@/lib/llm/geminiAuditor";
import { normalizeInput } from "@/lib/normalizeInput";
import { retrievePlaybook } from "@/lib/playbooks/retriever";
import { runPreScan } from "@/lib/scanner/preScanner";
import { scrubPii } from "@/lib/privacy/piiScrubber";
import { compileWorkspace } from "@/lib/verifier/compileWorkspace";
import { runDeterministicAudit } from "@/lib/verifier/fallbackAudit";
import { verifyAuditOutput } from "@/lib/verifier/quoteVerifier";
import {
  MAX_INPUT_CHARS,
  type AuditDiffSummary,
  type AuditExecutionMode,
  type AuditRequest,
  type AuditResponse,
  type AuditTransparency,
  type CompiledWorkspace,
  type VerifiedAuditResult,
} from "@/types/briefready";

function normalizeDiffToken(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsNormalizedPhrase(haystack: string, phrase: string): boolean {
  if (!haystack || !phrase) return false;
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escapeRegExp(phrase)}(?![\\p{L}\\p{N}])`,
    "iu",
  ).test(haystack);
}

/**
 * Round 3 Client-Reply Re-Audit Diff Mode:
 * Computes newly confirmed audit cards against `previousConfirmedQuotes` (when supplied
 * from a prior audit) or against boundary-safe baseline comparison of `previousAuditText`.
 */
export function computeAuditDiff(
  previousAuditText: string,
  currentWorkspace: CompiledWorkspace,
  previousConfirmedQuotes?: readonly string[],
): AuditDiffSummary | undefined {
  const prevNorm = normalizeInput(previousAuditText);
  if (prevNorm.normalizedLength === 0) {
    return undefined;
  }

  const newlyConfirmedIds: string[] = [];

  if (previousConfirmedQuotes !== undefined) {
    const prevConfirmedSet = new Set(
      previousConfirmedQuotes
        .map(normalizeDiffToken)
        .filter((q) => q.length > 0),
    );
    for (const card of currentWorkspace.auditCards) {
      if (card.status !== "confirmed") continue;
      const normQuote = card.quote ? normalizeDiffToken(card.quote) : "";
      if (!normQuote || !prevConfirmedSet.has(normQuote)) {
        newlyConfirmedIds.push(card.id);
      }
    }

    return {
      newlyConfirmedCount: newlyConfirmedIds.length,
      newlyConfirmedIds,
      remainingBlockerCount: currentWorkspace.readiness.p0Blockers,
    };
  }

  const prevPreScan = runPreScan(prevNorm.normalizedText);
  const prevPlaybook = retrievePlaybook(prevNorm.normalizedText);
  const prevBundle = runDeterministicAudit(prevNorm, prevPreScan, prevPlaybook);

  const prevConfirmedSet = new Set<string>();
  const prevPureUnclearQuotes = new Set<string>();

  for (const card of prevBundle.workspace.auditCards) {
    if (card.status === "confirmed" && card.quote) {
      prevConfirmedSet.add(normalizeDiffToken(card.quote));
    }
  }
  for (const smell of prevPreScan.smells) {
    if (smell.category !== "hidden_complexity") {
      prevPureUnclearQuotes.add(normalizeDiffToken(smell.quote));
    }
  }

  const prevTextNormalized = normalizeDiffToken(prevNorm.normalizedText);
  const hasUnchangedPrefix = currentWorkspace.submittedText.startsWith(
    prevNorm.normalizedText,
  );

  for (const card of currentWorkspace.auditCards) {
    if (card.status !== "confirmed") continue;
    const normQuote = card.quote ? normalizeDiffToken(card.quote) : "";

    const unchangedPrefixMatch =
      hasUnchangedPrefix &&
      card.span !== undefined &&
      card.span.end <= prevNorm.normalizedText.length &&
      !prevPureUnclearQuotes.has(normQuote);

    const alreadyConfirmed =
      normQuote.length > 0 &&
      (prevConfirmedSet.has(normQuote) ||
        unchangedPrefixMatch ||
        (containsNormalizedPhrase(prevTextNormalized, normQuote) &&
          !prevPureUnclearQuotes.has(normQuote)));

    if (!alreadyConfirmed) {
      newlyConfirmedIds.push(card.id);
    }
  }

  return {
    newlyConfirmedCount: newlyConfirmedIds.length,
    newlyConfirmedIds,
    remainingBlockerCount: currentWorkspace.readiness.p0Blockers,
  };
}

export interface ExecuteAuditOptions {
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  geminiClient?: GeminiGenerateClient;
}

/**
 * Executes the full 6-stage BriefReady pipeline cleanly without persistence or logging.
 * Supports `offline_rules` mode, Gemini structured extraction, and Zero-Crash
 * deterministic fallback on any AI timeout, rate-limit, or schema failure.
 */
export async function executeAuditPipeline(
  request: AuditRequest,
  options: ExecuteAuditOptions = {},
): Promise<AuditResponse> {
  const startedAt = Date.now();

  // Stage 1: Input Normalization (10,000-char cap, stray whitespace cleanup)
  const normalizedInput = normalizeInput(request.rawText);

  // Stage 2: Deterministic Hard-Fact & IEEE-29148 Smell Pre-Scan
  const preScan = runPreScan(normalizedInput.normalizedText);

  // Stage 3: Confidence-Gated, Negation-Safe 2-Tier Playbook Retrieval
  const playbook = retrievePlaybook(normalizedInput.normalizedText);

  const requestedMode = request.mode ?? "auto";
  const effectivePreviousAuditText =
    request.previousAuditText && request.privacyScrubbed
      ? scrubPii(request.previousAuditText).scrubbedText
      : request.previousAuditText;
  const effectivePreviousConfirmedQuotes =
    request.previousConfirmedQuotes && request.privacyScrubbed
      ? request.previousConfirmedQuotes.map((q) => scrubPii(q).scrubbedText)
      : request.previousConfirmedQuotes;
  const warnings: string[] = [];

  if (normalizedInput.wasTruncated) {
    warnings.push(
      `Client message exceeded ${MAX_INPUT_CHARS.toLocaleString()} characters and was capped safely at ${normalizedInput.normalizedLength.toLocaleString()} characters.`,
    );
  }
  if (request.privacyScrubbed) {
    warnings.push(
      "Client-side PII masking active; masked tokens remain reversible solely in browser memory.",
    );
  }

  let executionMode: AuditExecutionMode;
  let model: string | undefined;
  let retriedJsonRepair = false;
  let fallbackReason: string | undefined;
  let verification: VerifiedAuditResult;
  let workspace: CompiledWorkspace;

  if (requestedMode === "offline_rules") {
    // Strict-NDA Offline Local-Only Rule Mode: zero external AI API calls.
    executionMode = "offline_rules";
    const deterministic = runDeterministicAudit(normalizedInput, preScan, playbook);
    verification = deterministic.verification;
    workspace = deterministic.workspace;
    warnings.push(
      "Offline Local-Only Rule Mode active — audit ran deterministically with zero external API calls.",
    );
  } else {
    // Stage 4: Structured Auditor LLM (Gemini with 12s timeout + 1 repair retry)
    const geminiOutcome = await runGeminiAudit({
      normalizedText: normalizedInput.normalizedText,
      preScan,
      playbook,
      previousAuditText: effectivePreviousAuditText,
      apiKey: options.apiKey,
      model: options.model,
      timeoutMs: options.timeoutMs,
      client: options.geminiClient,
    });

    model = geminiOutcome.model;
    retriedJsonRepair = geminiOutcome.retriedJsonRepair;

    if (geminiOutcome.ok) {
      // Stage 5 & 6: Quote Verification Guardrail + Workspace Compiler
      executionMode = "gemini";
      verification = verifyAuditOutput(
        normalizedInput.normalizedText,
        geminiOutcome.rawOutput,
        preScan,
      );
      workspace = compileWorkspace(
        normalizedInput.normalizedText,
        verification,
        playbook,
      );
    } else {
      // Zero-Crash Availability: degrade transparently to deterministic fallback.
      executionMode = "fallback";
      fallbackReason = geminiOutcome.reason;
      const deterministic = runDeterministicAudit(
        normalizedInput,
        preScan,
        playbook,
      );
      verification = deterministic.verification;
      workspace = deterministic.workspace;
      warnings.push(
        "AI audit unavailable or invalid; displaying deterministic quote-grounded fallback audit.",
      );
    }
  }

  const hallucinationsBlocked = verification.stats.blockedHallucinationsCount;
  if (hallucinationsBlocked > 0) {
    warnings.push(
      `Quote Verifier intercepted ${hallucinationsBlocked} ungrounded AI claim(s) not found in the client request.`,
    );
  }

  const transparency: AuditTransparency = {
    executionMode,
    ...(model !== undefined ? { model } : {}),
    latencyMs: Date.now() - startedAt,
    retriedJsonRepair,
    ...(fallbackReason !== undefined ? { fallbackReason } : {}),
    hallucinationsBlocked,
    interceptedHallucinations: verification.interceptedHallucinations,
    warnings,
  };

  const diff = effectivePreviousAuditText
    ? computeAuditDiff(
        effectivePreviousAuditText,
        workspace,
        effectivePreviousConfirmedQuotes,
      )
    : undefined;

  return {
    normalizedInput,
    preScan,
    playbook,
    verification,
    workspace,
    transparency,
    ...(diff !== undefined ? { diff } : {}),
  };
}
