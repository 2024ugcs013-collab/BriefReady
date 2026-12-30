import type {
  BucketKey,
  InterceptedHallucination,
  LlmExtractedItem,
  LlmMissingFlag,
  PreScanResult,
  RawAuditOutput,
  TextSpan,
  VerificationStatus,
  VerifiedAuditResult,
  VerifiedContradiction,
  VerifiedItem,
} from "@/types/briefready";

export interface QuoteMatchResult {
  matched: boolean;
  verificationStatus: VerificationStatus;
  verifiedQuote: string;
  span: TextSpan | null;
}

interface NormalizedIndexMap {
  normalized: string;
  startMap: number[];
  endMap: number[];
}

const HAS_ALPHANUMERIC_OR_CURRENCY_RE = /[a-zA-Z0-9\p{L}\p{N}$₹€£]/u;
const PURE_SMELL_CATEGORIES = new Set([
  "vague_adjective",
  "elastic_deadline",
  "open_ended_trap",
]);

/**
 * Returns `true` for buckets whose confirmed concrete items belong on the
 * Deliverables Checklist (`deliverables_pages` and `features`).
 */
export function isDeliverableBucket(bucket: BucketKey): boolean {
  return bucket === "deliverables_pages" || bucket === "features";
}

function spansOverlap(a: TextSpan, b: TextSpan): boolean {
  return a.start < b.end && b.start < a.end;
}

function isWordBoundaryAligned(text: string, start: number, end: number): boolean {
  const prevChar = start > 0 ? text[start - 1] ?? "" : "";
  const firstChar = text[start] ?? "";
  const lastChar = end > 0 ? text[end - 1] ?? "" : "";
  const nextChar = end < text.length ? text[end] ?? "" : "";

  const leftOk = start === 0 || !/\w/.test(prevChar) || !/\w/.test(firstChar);
  const rightOk = end === text.length || !/\w/.test(nextChar) || !/\w/.test(lastChar);
  return leftOk && rightOk;
}

function pickBestCandidateSpan(
  text: string,
  candidates: readonly TextSpan[],
  occupiedSpans: readonly TextSpan[],
): TextSpan | null {
  if (candidates.length === 0) {
    return null;
  }

  let bestSpan: TextSpan | null = null;
  let bestScore = -1;

  for (const candidate of candidates) {
    const boundaryScore = isWordBoundaryAligned(text, candidate.start, candidate.end)
      ? 2
      : 0;
    const unoccupiedScore = occupiedSpans.some((used) => spansOverlap(used, candidate))
      ? 0
      : 1;
    const score = boundaryScore + unoccupiedScore;
    if (score > bestScore) {
      bestScore = score;
      bestSpan = candidate;
    }
  }

  return bestSpan;
}

function findAllExactSpans(haystack: string, needle: string): TextSpan[] {
  const spans: TextSpan[] = [];
  if (!needle) return spans;

  let fromIndex = 0;
  while (fromIndex <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, fromIndex);
    if (idx === -1) break;
    spans.push({ start: idx, end: idx + needle.length });
    fromIndex = idx + 1;
  }
  return spans;
}

function normalizeMatchChar(ch: string): string {
  if (ch === "’" || ch === "‘") return "'";
  if (ch === "“" || ch === "”") return '"';
  if (ch === "–" || ch === "—") return "-";
  return ch.toLowerCase();
}

function buildNormalizedIndexMap(text: string): NormalizedIndexMap {
  const normChars: string[] = [];
  const startMap: number[] = [];
  const endMap: number[] = [];

  let i = 0;
  while (i < text.length) {
    const ch = text[i] ?? "";
    if (/\s/.test(ch)) {
      const wsStart = i;
      while (i < text.length && /\s/.test(text[i] ?? "")) {
        i += 1;
      }
      if (normChars.length > 0 && i < text.length) {
        normChars.push(" ");
        startMap.push(wsStart);
        endMap.push(i);
      }
      continue;
    }

    const lower = normalizeMatchChar(ch);
    for (let j = 0; j < lower.length; j += 1) {
      normChars.push(lower[j] ?? "");
      startMap.push(i);
      endMap.push(i + 1);
    }
    i += 1;
  }

  while (normChars.length > 0 && normChars[normChars.length - 1] === " ") {
    normChars.pop();
    startMap.pop();
    endMap.pop();
  }

  return {
    normalized: normChars.join(""),
    startMap,
    endMap,
  };
}

function normalizeQueryText(quote: string): string {
  return quote
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .toLowerCase();
}

function findNormalizedSpans(
  submittedText: string,
  indexMap: NormalizedIndexMap,
  normalizedNeedle: string,
): TextSpan[] {
  const spans: TextSpan[] = [];
  if (!normalizedNeedle || indexMap.normalized.length < normalizedNeedle.length) {
    return spans;
  }

  let fromIndex = 0;
  while (fromIndex <= indexMap.normalized.length - normalizedNeedle.length) {
    const matchIdx = indexMap.normalized.indexOf(normalizedNeedle, fromIndex);
    if (matchIdx === -1) break;

    const origStart = indexMap.startMap[matchIdx];
    const origEnd = indexMap.endMap[matchIdx + normalizedNeedle.length - 1];
    if (
      origStart !== undefined &&
      origEnd !== undefined &&
      origEnd > origStart &&
      origEnd <= submittedText.length
    ) {
      spans.push({ start: origStart, end: origEnd });
    }
    fromIndex = matchIdx + 1;
  }

  return spans;
}

/**
 * Verifies a claimed `source_quote` against `submittedText`:
 * 1. Exact substring match -> `verified_exact`
 * 2. Whitespace/case-normalized match -> `verified_normalized`, replacing with verbatim substring
 * 3. No match -> `rejected`
 */
export function verifyQuoteAgainstText(
  submittedText: string,
  rawQuote: string,
  occupiedSpans: readonly TextSpan[] = [],
  cachedIndexMap?: NormalizedIndexMap,
): QuoteMatchResult {
  if (!submittedText || typeof rawQuote !== "string") {
    return {
      matched: false,
      verificationStatus: "rejected",
      verifiedQuote: "",
      span: null,
    };
  }

  const trimmed = rawQuote.trim();
  if (trimmed.length === 0 || !HAS_ALPHANUMERIC_OR_CURRENCY_RE.test(trimmed)) {
    return {
      matched: false,
      verificationStatus: "rejected",
      verifiedQuote: "",
      span: null,
    };
  }

  const exactCandidates = findAllExactSpans(submittedText, rawQuote);
  const exactSpan = pickBestCandidateSpan(submittedText, exactCandidates, occupiedSpans);
  if (exactSpan) {
    return {
      matched: true,
      verificationStatus: "verified_exact",
      verifiedQuote: submittedText.slice(exactSpan.start, exactSpan.end),
      span: exactSpan,
    };
  }

  const indexMap = cachedIndexMap ?? buildNormalizedIndexMap(submittedText);
  const normalizedNeedle = normalizeQueryText(rawQuote);
  const normCandidates = findNormalizedSpans(submittedText, indexMap, normalizedNeedle);
  const normSpan = pickBestCandidateSpan(submittedText, normCandidates, occupiedSpans);

  if (normSpan) {
    return {
      matched: true,
      verificationStatus: "verified_normalized",
      verifiedQuote: submittedText.slice(normSpan.start, normSpan.end),
      span: normSpan,
    };
  }

  return {
    matched: false,
    verificationStatus: "rejected",
    verifiedQuote: "",
    span: null,
  };
}

function overlapsActivePureSmell(
  span: TextSpan,
  preScan?: PreScanResult,
  dismissedSmellIds?: ReadonlySet<string>,
): boolean {
  if (!preScan) return false;
  return preScan.smells.some((smell) => {
    if (!PURE_SMELL_CATEGORIES.has(smell.category)) return false;
    if (
      smell.category === "vague_adjective" &&
      dismissedSmellIds?.has(smell.id)
    ) {
      return false;
    }
    return spansOverlap(smell.span, span);
  });
}

function buildMissingKey(item: Pick<LlmMissingFlag, "bucket" | "label" | "question">): string {
  return `${item.bucket}::${item.label.trim().toLowerCase()}::${item.question.trim().toLowerCase()}`;
}

function hasExactSameSpan(items: readonly VerifiedItem[], span: TextSpan): boolean {
  return items.some(
    (item) => item.span.start === span.start && item.span.end === span.end,
  );
}

function hasOverlappingItem(items: readonly VerifiedItem[], span: TextSpan): boolean {
  return items.some((item) => spansOverlap(item.span, span));
}

/**
 * Stage 5: Programmatic Quote-Verification Guardrail.
 *
 * Guarantees that zero ungrounded claims enter `confirmedItems` or `unclearItems`,
 * replaces normalized matches with verbatim substrings from `submittedText`,
 * logs every intercepted hallucination, and merges uncovered Stage 2 pre-scan anchors/smells.
 */
export function verifyAuditOutput(
  submittedText: string,
  rawOutput: RawAuditOutput,
  preScan?: PreScanResult,
): VerifiedAuditResult {
  const indexMap = buildNormalizedIndexMap(submittedText);
  const confirmedItems: VerifiedItem[] = [];
  const unclearItems: VerifiedItem[] = [];
  const contradictions: VerifiedContradiction[] = [];
  const missingItems: LlmMissingFlag[] = [];
  const seenMissingKeys = new Set<string>();
  const interceptedHallucinations: InterceptedHallucination[] = [];
  const occupiedSpans: TextSpan[] = [];
  const dismissedSmellIds = new Set(rawOutput.dismissed_smell_ids ?? []);

  let totalClaimedConfirmed = 0;
  let verifiedExactCount = 0;
  let verifiedNormalizedCount = 0;

  const pushMissingUnique = (flag: LlmMissingFlag): void => {
    const key = buildMissingKey(flag);
    if (seenMissingKeys.has(key)) return;
    seenMissingKeys.add(key);
    missingItems.push(flag);
  };

  for (const flag of rawOutput.missing) {
    pushMissingUnique(flag);
  }

  for (const item of rawOutput.items) {
    const match = verifyQuoteAgainstText(
      submittedText,
      item.source_quote,
      occupiedSpans,
      indexMap,
    );

    if (!match.matched || match.verificationStatus === "rejected" || !match.span) {
      if (item.status === "confirmed") {
        totalClaimedConfirmed += 1;
      }
      const action =
        item.status === "confirmed" && item.summary.trim().length > 0
          ? "downgraded_to_missing"
          : "dropped";

      interceptedHallucinations.push({
        itemId: item.id,
        attemptedStatus: item.status,
        bucket: item.bucket,
        summary: item.summary,
        attemptedQuote: item.source_quote,
        action,
        reason:
          "Claimed source_quote was not found verbatim or normalized in the submitted client text.",
      });

      if (action === "downgraded_to_missing") {
        pushMissingUnique({
          id: `downgraded_${item.id}`,
          bucket: item.bucket,
          label: item.summary,
          reason:
            "Blocked ungrounded AI claim — verify directly with the client before confirming.",
          priority: "P0",
          question: "",
        });
      }
      continue;
    }

    // Prevent pure subjective/elastic/open-ended smell phrases (even when expanded
    // with adjacent words) from sneaking into Confirmed, while respecting dismissed literal nouns.
    const effectiveStatus: LlmExtractedItem["status"] =
      item.status === "confirmed" &&
      overlapsActivePureSmell(match.span, preScan, dismissedSmellIds)
        ? "unclear"
        : item.status;

    const targetList =
      effectiveStatus === "confirmed" ? confirmedItems : unclearItems;
    if (hasExactSameSpan(targetList, match.span)) {
      continue;
    }

    if (item.status === "confirmed") {
      totalClaimedConfirmed += 1;
    }
    occupiedSpans.push(match.span);
    if (match.verificationStatus === "verified_exact") {
      verifiedExactCount += 1;
    } else {
      verifiedNormalizedCount += 1;
    }

    const verified: VerifiedItem = {
      ...item,
      status: effectiveStatus,
      source_quote: match.verifiedQuote,
      verifiedQuote: match.verifiedQuote,
      span: match.span,
      verificationStatus: match.verificationStatus,
      origin: "llm",
      risk_reason:
        effectiveStatus === "unclear" && !item.risk_reason
          ? "Ambiguous wording flagged by pre-scan guardrail; clarify before confirming."
          : item.risk_reason,
    };

    if (effectiveStatus === "confirmed") {
      confirmedItems.push(verified);
    } else {
      unclearItems.push(verified);
    }
  }

  for (const contradiction of rawOutput.contradictions) {
    const matchA = verifyQuoteAgainstText(
      submittedText,
      contradiction.quote_a,
      occupiedSpans,
      indexMap,
    );
    const matchB = verifyQuoteAgainstText(
      submittedText,
      contradiction.quote_b,
      occupiedSpans,
      indexMap,
    );

    if (
      !matchA.matched ||
      !matchB.matched ||
      matchA.verificationStatus === "rejected" ||
      matchB.verificationStatus === "rejected" ||
      !matchA.span ||
      !matchB.span
    ) {
      interceptedHallucinations.push({
        itemId: contradiction.id,
        attemptedStatus: "unclear",
        bucket: contradiction.bucket,
        summary: contradiction.summary,
        attemptedQuote: `${contradiction.quote_a} | ${contradiction.quote_b}`,
        action: "dropped",
        reason:
          "One or both contradiction quotes were not found in the submitted client text.",
      });
      continue;
    }

    const verificationStatus: Exclude<VerificationStatus, "rejected"> =
      matchA.verificationStatus === "verified_normalized" ||
      matchB.verificationStatus === "verified_normalized"
        ? "verified_normalized"
        : "verified_exact";

    contradictions.push({
      id: contradiction.id,
      bucket: contradiction.bucket,
      summary: contradiction.summary,
      verifiedQuoteA: matchA.verifiedQuote,
      verifiedQuoteB: matchB.verifiedQuote,
      spanA: matchA.span,
      spanB: matchB.span,
      verificationStatus,
      question: contradiction.question,
    });
  }

  // Guarantee 100% recall on deterministic Stage 2 anchors and smells even if LLM missed them,
  // while respecting explicit Stage 4 literal-noun dismissals on vague adjectives.
  if (preScan) {
    for (const anchor of preScan.anchors) {
      const exactSlice = submittedText.slice(anchor.span.start, anchor.span.end);
      if (exactSlice !== anchor.quote) continue;
      if (hasOverlappingItem(confirmedItems, anchor.span)) continue;

      confirmedItems.push({
        id: `verified_${anchor.id}`,
        bucket: anchor.bucketHint,
        status: "confirmed",
        summary: anchor.label,
        source_quote: exactSlice,
        verifiedQuote: exactSlice,
        span: anchor.span,
        verificationStatus: "verified_exact",
        origin: "prescan_anchor",
        is_deliverable: isDeliverableBucket(anchor.bucketHint),
      });
    }

    for (const smell of preScan.smells) {
      if (
        smell.category === "vague_adjective" &&
        dismissedSmellIds.has(smell.id)
      ) {
        continue;
      }
      const exactSlice = submittedText.slice(smell.span.start, smell.span.end);
      if (exactSlice !== smell.quote) continue;
      if (hasOverlappingItem(unclearItems, smell.span)) continue;
      if (
        smell.category === "hidden_complexity" &&
        hasOverlappingItem(confirmedItems, smell.span)
      ) {
        continue;
      }

      unclearItems.push({
        id: `verified_${smell.id}`,
        bucket: smell.bucketHint,
        status: "unclear",
        summary: `Clarify "${exactSlice}"`,
        source_quote: exactSlice,
        verifiedQuote: exactSlice,
        span: smell.span,
        verificationStatus: "verified_exact",
        origin: "prescan_smell",
        risk_reason: smell.reason,
      });
    }
  }

  return {
    confirmedItems,
    unclearItems,
    contradictions,
    missingItems,
    draftQuestions: [...rawOutput.questions],
    interceptedHallucinations,
    stats: {
      totalClaimedConfirmed,
      verifiedExactCount,
      verifiedNormalizedCount,
      blockedHallucinationsCount: interceptedHallucinations.length,
    },
  };
}
