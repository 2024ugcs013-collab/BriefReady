import type {
  HighlightKind,
  HighlightSpan,
  TextSpan,
  VerifiedAuditResult,
} from "@/types/briefready";

export interface HighlightInputInterval {
  auditId: string;
  kind: HighlightKind;
  span: TextSpan;
}

function sameIdList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Stage 6A: Sweep-Line Interval Merger.
 *
 * Converts potentially overlapping or nested Confirmed/Unclear spans into
 * strictly non-overlapping `HighlightSpan[]` ordered by `start`, preserving
 * `linkedAuditIds` for click-to-scroll pulse sync on the left pane.
 * When Confirmed and Unclear spans overlap, `unclear` takes visual precedence.
 */
export function mergeHighlightIntervals(
  submittedText: string,
  intervals: readonly HighlightInputInterval[],
): HighlightSpan[] {
  if (!submittedText || intervals.length === 0) {
    return [];
  }

  const maxLen = submittedText.length;
  const bounded: Array<{
    auditId: string;
    kind: HighlightKind;
    start: number;
    end: number;
  }> = [];

  for (const iv of intervals) {
    const start = Math.max(0, Math.min(maxLen, iv.span.start));
    const end = Math.max(0, Math.min(maxLen, iv.span.end));
    if (start < end && iv.auditId) {
      bounded.push({
        auditId: iv.auditId,
        kind: iv.kind,
        start,
        end,
      });
    }
  }

  if (bounded.length === 0) {
    return [];
  }

  const boundarySet = new Set<number>();
  for (const iv of bounded) {
    boundarySet.add(iv.start);
    boundarySet.add(iv.end);
  }
  const boundaries = Array.from(boundarySet).sort((a, b) => a - b);

  const rawSegments: Array<{
    start: number;
    end: number;
    kind: HighlightKind;
    linkedAuditIds: string[];
  }> = [];

  for (let i = 0; i < boundaries.length - 1; i += 1) {
    const segStart = boundaries[i];
    const segEnd = boundaries[i + 1];
    if (segStart === undefined || segEnd === undefined || segStart >= segEnd) {
      continue;
    }

    const active = bounded.filter(
      (iv) => iv.start <= segStart && iv.end >= segEnd,
    );
    if (active.length === 0) {
      continue;
    }

    const kind: HighlightKind = active.some((iv) => iv.kind === "unclear")
      ? "unclear"
      : "confirmed";

    const linkedAuditIds = Array.from(
      new Set(active.map((iv) => iv.auditId)),
    ).sort();

    const prev = rawSegments[rawSegments.length - 1];
    if (
      prev &&
      prev.end === segStart &&
      prev.kind === kind &&
      sameIdList(prev.linkedAuditIds, linkedAuditIds)
    ) {
      prev.end = segEnd;
      continue;
    }

    rawSegments.push({
      start: segStart,
      end: segEnd,
      kind,
      linkedAuditIds,
    });
  }

  return rawSegments.map((seg, index) => ({
    id: `hl_${index + 1}`,
    start: seg.start,
    end: seg.end,
    kind: seg.kind,
    quote: submittedText.slice(seg.start, seg.end),
    linkedAuditIds: seg.linkedAuditIds,
  }));
}

/**
 * Collects verified Confirmed, Unclear, and Contradiction spans from Stage 5
 * and runs the sweep-line merger to produce non-overlapping highlights.
 */
export function buildHighlightSpansFromVerification(
  submittedText: string,
  verified: VerifiedAuditResult,
  idMap?: ReadonlyMap<string, string>,
): HighlightSpan[] {
  const intervals: HighlightInputInterval[] = [];

  for (const item of verified.confirmedItems) {
    intervals.push({
      auditId: idMap?.get(item.id) ?? item.id,
      kind: "confirmed",
      span: item.span,
    });
  }

  for (const item of verified.unclearItems) {
    intervals.push({
      auditId: idMap?.get(item.id) ?? item.id,
      kind: "unclear",
      span: item.span,
    });
  }

  for (const contradiction of verified.contradictions) {
    const auditId = idMap?.get(contradiction.id) ?? contradiction.id;
    intervals.push(
      { auditId, kind: "unclear", span: contradiction.spanA },
      { auditId, kind: "unclear", span: contradiction.spanB },
    );
  }

  return mergeHighlightIntervals(submittedText, intervals);
}
