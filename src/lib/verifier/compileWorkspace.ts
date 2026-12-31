import { isDeliverableBucket } from "@/lib/verifier/quoteVerifier";
import {
  BUCKET_KEYS,
  BUCKET_META,
  DEFAULT_UNRESOLVED_LABEL,
  MAX_PRIMARY_QUESTIONS,
  type BriefSection,
  type BriefSlot,
  type BucketKey,
  type ChecklistItem,
  type ClientQuestion,
  type CompiledWorkspace,
  type DomainProbe,
  type HighlightKind,
  type HighlightSpan,
  type LlmMissingFlag,
  type PlaybookRetrievalResult,
  type QuestionPriority,
  type ReadinessSummary,
  type ScopeAuditCard,
  type TextSpan,
  type UniversalPillar,
  type VerifiedAuditResult,
  type VerifiedContradiction,
  type VerifiedItem,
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

/* -------------------------------------------------------------------------- */
/* Stage 6B: Deterministic Workspace Compiler                                 */
/* -------------------------------------------------------------------------- */

const BUCKET_ORDER: Readonly<Record<BucketKey, number>> = {
  deliverables_pages: 0,
  features: 1,
  dates_timeline: 2,
  responsibilities_content: 3,
  constraints: 4,
  definition_of_done: 5,
};

const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "of",
  "to",
  "for",
  "in",
  "on",
  "with",
  "is",
  "are",
  "what",
  "which",
  "who",
  "will",
  "you",
  "your",
  "this",
  "that",
  "be",
  "any",
  "if",
  "can",
  "do",
  "need",
  "needed",
  "exact",
  "clarify",
]);

function tokenizeMeaningfulWords(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
  return new Set(tokens);
}

function countSharedTokens(a: Set<string>, b: Set<string>): number {
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  return intersection;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  const intersection = countSharedTokens(a, b);
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function overlapCoefficient(a: Set<string>, b: Set<string>): number {
  const denom = Math.min(a.size, b.size);
  if (denom === 0) return 0;
  return countSharedTokens(a, b) / denom;
}

function isValidConfirmedSlice(submittedText: string, item: VerifiedItem): boolean {
  if (item.span.start < 0 || item.span.end > submittedText.length) return false;
  if (item.span.start >= item.span.end) return false;
  return submittedText.slice(item.span.start, item.span.end) === item.verifiedQuote;
}

function isDeliverableEligible(item: VerifiedItem): boolean {
  if (item.is_deliverable === true) return true;
  if (item.is_deliverable === false) return false;
  return isDeliverableBucket(item.bucket);
}

const EXPLICIT_PLATFORM_PROBES = new Set(["ecom_platform"]);
const PLATFORM_NEGATION_RE =
  /\b(?:no|not|without|skip|avoid|don['’]t\s+need|do\s+not\s+need)\s+(?:a\s+)?(?:shopify|woocommerce|magento|custom\s+store)\b/i;

export function isProbeAddressed(
  probe: DomainProbe,
  confirmedItems: readonly VerifiedItem[],
  submittedText?: string,
): boolean {
  const corpus = confirmedItems
    .map((item) => `${item.summary} ${item.verifiedQuote}`.toLowerCase())
    .join(" ");

  if (probe.checkKeywords.some((kw) => corpus.includes(kw.toLowerCase()))) {
    return true;
  }

  if (
    submittedText &&
    EXPLICIT_PLATFORM_PROBES.has(probe.id) &&
    !PLATFORM_NEGATION_RE.test(submittedText)
  ) {
    return /\b(?:shopify|woocommerce|magento)\b/i.test(submittedText);
  }

  return false;
}

function collectMissingFlags(
  submittedText: string,
  verified: VerifiedAuditResult,
  confirmedItems: readonly VerifiedItem[],
  unclearItems: readonly VerifiedItem[],
  contradictions: readonly VerifiedContradiction[],
  playbook: PlaybookRetrievalResult,
): LlmMissingFlag[] {
  const flags: LlmMissingFlag[] = [];
  const coveredBuckets = new Set<BucketKey>(confirmedItems.map((item) => item.bucket));
  const unclearBuckets = new Set<BucketKey>(unclearItems.map((item) => item.bucket));
  const contradictionBuckets = new Set<BucketKey>(
    contradictions.map((c) => c.bucket),
  );
  const seenKeys = new Set<string>();
  const coveredPillarOrProbeIds = new Set<string>();

  const addFlag = (flag: LlmMissingFlag): void => {
    const key = `${flag.bucket}::${flag.label.trim().toLowerCase()}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    if (flag.pillar_or_probe_id) {
      coveredPillarOrProbeIds.add(flag.pillar_or_probe_id);
    }
    flags.push(flag);
  };

  for (const flag of verified.missingItems) {
    // Intercepted AI hallucinations remain in verification.interceptedHallucinations;
    // do not inject fabricated claims as Tab 1/Tab 2 requirements or questions.
    if (flag.id.startsWith("downgraded_")) continue;
    addFlag(flag);
  }

  if (playbook.tier2Activated) {
    for (const probe of playbook.domainProbes) {
      const alreadyFlagged =
        coveredPillarOrProbeIds.has(probe.id) ||
        flags.some(
          (f) =>
            f.label.trim().toLowerCase() === probe.label.trim().toLowerCase(),
        );
      if (
        !alreadyFlagged &&
        !isProbeAddressed(probe, confirmedItems, submittedText)
      ) {
        addFlag({
          id: `missing_${probe.id}`,
          bucket: probe.bucket,
          pillar_or_probe_id: probe.id,
          label: probe.label,
          reason: `Domain playbook (${playbook.selectedDomain}) requires confirmation for ${probe.label.toLowerCase()}.`,
          priority: probe.priority,
          question: probe.question,
        });
      }
    }
  }

  for (const pillar of playbook.universalPillars as readonly UniversalPillar[]) {
    const alreadyInMissing =
      coveredPillarOrProbeIds.has(pillar.id) ||
      flags.some((f) => f.bucket === pillar.key);
    const hasConfirmedWithoutUnclear =
      coveredBuckets.has(pillar.key) && !unclearBuckets.has(pillar.key);
    const hasContradiction = contradictionBuckets.has(pillar.key);

    if (!hasConfirmedWithoutUnclear && !alreadyInMissing && !hasContradiction) {
      addFlag({
        id: `missing_${pillar.id}`,
        bucket: pillar.key,
        pillar_or_probe_id: pillar.id,
        label: pillar.label,
        reason: `No confirmed ${pillar.label.toLowerCase()} details found in client request.`,
        priority: pillar.priority,
        question: pillar.defaultQuestion,
      });
    }
  }

  return flags;
}

function containsWholePhrase(haystack: string, phrase: string): boolean {
  if (!haystack || phrase.length < 3) return false;
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<!\\w)${escaped}(?!\\w)`, "i").test(haystack);
}

interface DraftQuestionCandidate {
  bucket: BucketKey;
  priority: QuestionPriority;
  question: string;
  rationale?: string;
  linkedAuditIds: string[];
  pillarOrProbeId?: string;
  sourceKind: "contradiction" | "missing" | "llm_draft" | "unclear";
  topicCorpus: string;
  topicTokens: Set<string>;
  matchPhrase?: string;
  isBroadCatchAll: boolean;
}

function buildGapMergedQuestions(
  auditCards: readonly ScopeAuditCard[],
  verified: VerifiedAuditResult,
  missingFlags: readonly LlmMissingFlag[],
  rawToAuditId: ReadonlyMap<string, string>,
  playbook: PlaybookRetrievalResult,
): {
  primary: ClientQuestion[];
  overflow: ClientQuestion[];
} {
  const candidates: DraftQuestionCandidate[] = [];
  const probeById = new Map<string, DomainProbe>(
    playbook.domainProbes.map((probe) => [probe.id, probe]),
  );

  for (const contradiction of verified.contradictions) {
    const auditId = rawToAuditId.get(contradiction.id) ?? contradiction.id;
    const corpus = `${contradiction.summary} ${contradiction.question}`.toLowerCase();
    candidates.push({
      bucket: contradiction.bucket,
      priority: "P0",
      question: contradiction.question,
      rationale: contradiction.summary,
      linkedAuditIds: [auditId],
      sourceKind: "contradiction",
      topicCorpus: corpus,
      topicTokens: tokenizeMeaningfulWords(corpus),
      isBroadCatchAll: true,
    });
  }

  for (const flag of missingFlags) {
    if (!flag.question.trim()) continue;
    const auditId = rawToAuditId.get(flag.id);
    if (!auditId) continue;
    const probe = flag.pillar_or_probe_id
      ? probeById.get(flag.pillar_or_probe_id)
      : undefined;
    const corpus = [
      flag.label,
      flag.question,
      ...(probe ? probe.checkKeywords : []),
    ]
      .join(" ")
      .toLowerCase();
    candidates.push({
      bucket: flag.bucket,
      priority: flag.priority,
      question: flag.question,
      rationale: flag.reason,
      linkedAuditIds: [auditId],
      pillarOrProbeId: flag.pillar_or_probe_id,
      sourceKind: "missing",
      topicCorpus: corpus,
      topicTokens: tokenizeMeaningfulWords(corpus),
      isBroadCatchAll:
        !probe &&
        (flag.pillar_or_probe_id?.startsWith("pillar_") ?? true),
    });
  }

  const validAuditIdSet = new Set(auditCards.map((c) => c.id));
  for (const draft of verified.draftQuestions) {
    const rawLinkedIds = draft.linked_item_ids ?? [];
    const linkedIds = rawLinkedIds
      .map((rawId) => rawToAuditId.get(rawId) ?? rawId)
      .filter((id) => validAuditIdSet.has(id));

    if (rawLinkedIds.length > 0 && linkedIds.length === 0) {
      continue;
    }

    const corpus = draft.question.toLowerCase();
    candidates.push({
      bucket: draft.bucket,
      priority: draft.priority,
      question: draft.question,
      linkedAuditIds: linkedIds,
      sourceKind: "llm_draft",
      topicCorpus: corpus,
      topicTokens: tokenizeMeaningfulWords(corpus),
      isBroadCatchAll: false,
    });
  }

  for (const card of auditCards) {
    if (card.status !== "unclear" || card.isContradiction) continue;
    const alreadyCoveredById = candidates.some((q) =>
      q.linkedAuditIds.includes(card.id),
    );
    if (alreadyCoveredById) continue;

    const topicSource = [card.quote ?? "", card.title].join(" ").toLowerCase();
    candidates.push({
      bucket: card.bucket,
      priority: card.bucket === "definition_of_done" ? "P1" : "P0",
      question:
        card.quote !== undefined
          ? `Could you clarify what "${card.quote}" specifically means for ${BUCKET_META[card.bucket].label.toLowerCase()}?`
          : `Can you clarify ${card.title.toLowerCase()}?`,
      rationale: card.riskReason,
      linkedAuditIds: [card.id],
      sourceKind: "unclear",
      topicCorpus: topicSource,
      topicTokens: tokenizeMeaningfulWords(topicSource),
      ...(card.quote !== undefined
        ? { matchPhrase: card.quote.trim().toLowerCase() }
        : {}),
      isBroadCatchAll: false,
    });
  }

  const merged: DraftQuestionCandidate[] = [];

  for (const candidate of candidates) {
    const trimmedQuestion = candidate.question.trim();
    if (!trimmedQuestion) continue;

    const candidateTokens = tokenizeMeaningfulWords(trimmedQuestion);
    const sameNormMatch = merged.find(
      (item) =>
        item.question.trim().toLowerCase() === trimmedQuestion.toLowerCase(),
    );
    const linkedMatch =
      sameNormMatch ??
      merged.find(
        (item) =>
          item.bucket === candidate.bucket &&
          candidate.linkedAuditIds.some((id) => item.linkedAuditIds.includes(id)),
      );

    let bestTopicMatch: DraftQuestionCandidate | undefined = linkedMatch;
    if (!bestTopicMatch) {
      let bestScore = 0;
      for (const item of merged) {
        if (item.bucket !== candidate.bucket) continue;
        if (
          item.pillarOrProbeId &&
          candidate.pillarOrProbeId &&
          item.pillarOrProbeId !== candidate.pillarOrProbeId
        ) {
          continue;
        }

        const itemCompareTokens =
          item.sourceKind === "unclear"
            ? item.topicTokens
            : tokenizeMeaningfulWords(item.question);
        const candidateCompareTokens =
          candidate.sourceKind === "unclear"
            ? candidate.topicTokens
            : candidateTokens;
        const jaccard = jaccardSimilarity(
          itemCompareTokens,
          candidateCompareTokens,
        );
        const sharedCompareCount = countSharedTokens(
          itemCompareTokens,
          candidateCompareTokens,
        );
        const overlap = overlapCoefficient(
          itemCompareTokens,
          candidateCompareTokens,
        );
        const strongQuestionOverlap =
          candidate.sourceKind !== "unclear" &&
          item.sourceKind !== "unclear" &&
          ((overlap >= 0.5 && sharedCompareCount >= 2) ||
            sharedCompareCount >= 3);

        let phraseMatch = false;
        let sharedTopicTokens = 0;
        if (candidate.sourceKind === "unclear" || item.sourceKind === "unclear") {
          phraseMatch =
            candidate.matchPhrase !== undefined &&
            containsWholePhrase(item.topicCorpus, candidate.matchPhrase);
          for (const tok of candidate.topicTokens) {
            if (item.topicTokens.has(tok)) {
              sharedTopicTokens += 1;
            }
          }
        }

        if (
          !phraseMatch &&
          sharedTopicTokens === 0 &&
          jaccard < 0.4 &&
          !strongQuestionOverlap
        ) {
          continue;
        }

        const score =
          (phraseMatch ? 10 : 0) +
          sharedTopicTokens * 2 +
          (jaccard >= 0.4 ? jaccard : 0) +
          (strongQuestionOverlap ? overlap + sharedCompareCount * 0.1 : 0) +
          (item.priority === "P0" ? 0.25 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestTopicMatch = item;
        }
      }
    }

    const existing =
      bestTopicMatch ??
      (candidate.sourceKind === "unclear"
        ? merged.find(
            (item) =>
              item.bucket === candidate.bucket &&
              item.isBroadCatchAll &&
              item.priority === "P0",
          )
        : undefined);

    if (!existing) {
      merged.push({
        ...candidate,
        question: trimmedQuestion,
        linkedAuditIds: Array.from(new Set(candidate.linkedAuditIds)),
      });
      continue;
    }

    existing.linkedAuditIds = Array.from(
      new Set([...existing.linkedAuditIds, ...candidate.linkedAuditIds]),
    );
    if (candidate.priority === "P0") {
      existing.priority = "P0";
    }
    const targetsUnstructuredMissing =
      existing.sourceKind === "missing" &&
      !existing.pillarOrProbeId &&
      existing.linkedAuditIds.some((id) =>
        candidate.linkedAuditIds.includes(id),
      );
    if (
      targetsUnstructuredMissing &&
      candidate.sourceKind === "llm_draft" &&
      trimmedQuestion.length > 15
    ) {
      existing.question = trimmedQuestion;
    }
  }

  merged.sort((a, b) => {
    if (a.priority !== b.priority) {
      return a.priority === "P0" ? -1 : 1;
    }
    const bucketDiff = BUCKET_ORDER[a.bucket] - BUCKET_ORDER[b.bucket];
    if (bucketDiff !== 0) return bucketDiff;
    return b.linkedAuditIds.length - a.linkedAuditIds.length;
  });

  const materialized: ClientQuestion[] = merged.map((item, idx) => ({
    id: `q_${idx + 1}`,
    bucket: item.bucket,
    priority: item.priority,
    question: item.question,
    rationale: item.rationale,
    linkedAuditIds: item.linkedAuditIds,
    resolved: false,
  }));

  return {
    primary: materialized.slice(0, MAX_PRIMARY_QUESTIONS),
    overflow: materialized.slice(MAX_PRIMARY_QUESTIONS),
  };
}

function buildBriefSections(
  auditCards: readonly ScopeAuditCard[],
): BriefSection[] {
  return BUCKET_KEYS.map((bucket) => {
    const meta = BUCKET_META[bucket];
    const bucketCards = auditCards.filter((card) => card.bucket === bucket);
    const confirmedCards = bucketCards.filter((c) => c.status === "confirmed");
    const unresolvedCards = bucketCards.filter((c) => c.status !== "confirmed");

    const slots: BriefSlot[] = [];

    for (const card of confirmedCards) {
      slots.push({
        id: `slot_${card.id}`,
        bucket,
        label: card.title,
        value: card.title,
        provenance: "confirmed_quote",
        sourceQuote: card.quote,
        span: card.span,
        linkedAuditId: card.id,
        linkedQuestionId: card.linkedQuestionId,
        isDeliverable: card.isDeliverable,
      });
    }

    for (const card of unresolvedCards) {
      slots.push({
        id: `slot_${card.id}`,
        bucket,
        label: card.title,
        value: DEFAULT_UNRESOLVED_LABEL,
        provenance: "to_be_confirmed",
        sourceQuote: card.quote,
        span: card.span,
        linkedAuditId: card.id,
        linkedQuestionId: card.linkedQuestionId,
        isDeliverable: false,
      });
    }

    if (slots.length === 0) {
      slots.push({
        id: `slot_empty_${bucket}`,
        bucket,
        label: meta.label,
        value: DEFAULT_UNRESOLVED_LABEL,
        provenance: "to_be_confirmed",
        isDeliverable: false,
      });
    }

    return {
      bucket,
      label: meta.label,
      description: meta.description,
      slots,
    };
  });
}

function buildDeliverablesChecklist(
  submittedText: string,
  auditCards: readonly ScopeAuditCard[],
): ChecklistItem[] {
  const checklist: ChecklistItem[] = [];

  for (const card of auditCards) {
    // Zero-Assumption Invariant: only verified confirmed items enter the checklist.
    if (card.status !== "confirmed" || card.provenance !== "confirmed_quote") {
      continue;
    }
    if (!card.isDeliverable) {
      continue;
    }
    if (
      !card.span ||
      !card.quote ||
      submittedText.slice(card.span.start, card.span.end) !== card.quote
    ) {
      continue;
    }

    checklist.push({
      id: `chk_${card.id}`,
      bucket: card.bucket,
      text: card.title,
      checked: false,
      provenance: "confirmed_quote",
      sourceQuote: card.quote,
      span: card.span,
      linkedAuditId: card.id,
    });
  }

  return checklist;
}

/**
 * Pure deterministic Readiness Meter calculation reused by backend compiler
 * and frontend inline resolution updates.
 */
export function computeReadinessSummary(params: {
  auditCards: readonly ScopeAuditCard[];
  briefSections: readonly BriefSection[];
  clientQuestions: readonly ClientQuestion[];
  overflowQuestions: readonly ClientQuestion[];
}): ReadinessSummary {
  const allQuestions = [...params.clientQuestions, ...params.overflowQuestions];
  const p0Blockers = allQuestions.filter(
    (q) => !q.resolved && q.priority === "P0",
  ).length;
  const p1Questions = allQuestions.filter(
    (q) => !q.resolved && q.priority === "P1",
  ).length;

  let confirmedCount = 0;
  let unclearCount = 0;
  let missingCount = 0;
  for (const card of params.auditCards) {
    if (card.status === "confirmed") confirmedCount += 1;
    else if (card.status === "unclear") unclearCount += 1;
    else missingCount += 1;
  }

  let totalSlots = 0;
  let resolvedSlots = 0;
  for (const section of params.briefSections) {
    for (const slot of section.slots) {
      totalSlots += 1;
      if (slot.provenance !== "to_be_confirmed") {
        resolvedSlots += 1;
      }
    }
  }

  let score = 0;
  if (totalSlots > 0) {
    if (resolvedSlots === totalSlots && p0Blockers === 0 && p1Questions === 0) {
      score = 100;
    } else {
      const slotScore = (resolvedSlots / totalSlots) * 80;
      const clarityBase = Math.max(0, 20 - p0Blockers * 3 - p1Questions);
      // Cap at 90% while any P0 blocker remains unresolved per Engineering Build Plan.
      const ceiling = p0Blockers > 0 ? 90 : 95;
      score = Math.min(ceiling, Math.max(5, Math.round(slotScore + clarityBase)));
    }
  }

  return {
    score,
    p0Blockers,
    p1Questions,
    confirmedCount,
    unclearCount,
    missingCount,
    totalSlots,
    resolvedSlots,
  };
}

/**
 * Stage 6B: Pure TypeScript Deterministic Workspace Compiler.
 *
 * Transforms Stage 5 verified data + Stage 3 playbook context into all 4 UI tabs,
 * non-overlapping sweep-line highlights, capped 4-6 P0/P1 client questions,
 * and Readiness Summary with 0% unconfirmed checklist leakage.
 */
export function compileWorkspace(
  submittedText: string,
  verified: VerifiedAuditResult,
  playbook: PlaybookRetrievalResult,
): CompiledWorkspace {
  const validConfirmed = verified.confirmedItems.filter((item) =>
    isValidConfirmedSlice(submittedText, item),
  );
  const validUnclear = verified.unclearItems.filter((item) =>
    isValidConfirmedSlice(submittedText, item),
  );
  const validContradictions = verified.contradictions.filter(
    (c) =>
      submittedText.slice(c.spanA.start, c.spanA.end) === c.verifiedQuoteA &&
      submittedText.slice(c.spanB.start, c.spanB.end) === c.verifiedQuoteB,
  );

  const missingFlags = collectMissingFlags(
    submittedText,
    verified,
    validConfirmed,
    validUnclear,
    validContradictions,
    playbook,
  );
  const rawToAuditId = new Map<string, string>();
  const auditCards: ScopeAuditCard[] = [];
  let cardSeq = 0;

  const nextAuditId = (prefix: string): string => {
    cardSeq += 1;
    return `audit_${prefix}_${cardSeq}`;
  };

  for (const item of validConfirmed) {
    const id = nextAuditId("confirmed");
    rawToAuditId.set(item.id, id);
    auditCards.push({
      id,
      status: "confirmed",
      provenance: "confirmed_quote",
      bucket: item.bucket,
      title: item.summary,
      quote: item.verifiedQuote,
      span: item.span,
      verificationStatus: item.verificationStatus,
      isDeliverable: isDeliverableEligible(item),
    });
  }

  for (const item of validUnclear) {
    const id = nextAuditId("unclear");
    rawToAuditId.set(item.id, id);
    auditCards.push({
      id,
      status: "unclear",
      provenance: "to_be_confirmed",
      bucket: item.bucket,
      title: item.summary,
      quote: item.verifiedQuote,
      span: item.span,
      verificationStatus: item.verificationStatus,
      riskReason: item.risk_reason ?? "Ambiguous wording requires client confirmation.",
      isDeliverable: false,
    });
  }

  for (const contradiction of validContradictions) {
    const id = nextAuditId("contradiction");
    rawToAuditId.set(contradiction.id, id);
    auditCards.push({
      id,
      status: "unclear",
      provenance: "to_be_confirmed",
      bucket: contradiction.bucket,
      title: contradiction.summary,
      quote: `"${contradiction.verifiedQuoteA}" vs "${contradiction.verifiedQuoteB}"`,
      span: contradiction.spanA,
      verificationStatus: contradiction.verificationStatus,
      riskReason: "Conflicting statements detected in client request.",
      isContradiction: true,
      isDeliverable: false,
    });
  }

  for (const flag of missingFlags) {
    const id = nextAuditId("missing");
    rawToAuditId.set(flag.id, id);
    auditCards.push({
      id,
      status: "missing",
      provenance: "to_be_confirmed",
      bucket: flag.bucket,
      title: flag.label,
      riskReason: flag.reason,
      isDeliverable: false,
    });
  }

  const sanitizedVerified: VerifiedAuditResult = {
    ...verified,
    confirmedItems: validConfirmed,
    unclearItems: validUnclear,
    contradictions: validContradictions,
  };

  const highlights = buildHighlightSpansFromVerification(
    submittedText,
    sanitizedVerified,
    rawToAuditId,
  );

  const { primary: clientQuestions, overflow: overflowQuestions } =
    buildGapMergedQuestions(
      auditCards,
      sanitizedVerified,
      missingFlags,
      rawToAuditId,
      playbook,
    );

  const allQuestions = [...clientQuestions, ...overflowQuestions];
  for (const card of auditCards) {
    if (card.status === "confirmed") continue;
    const directQuestion = allQuestions.find((q) =>
      q.linkedAuditIds.includes(card.id),
    );
    const bucketQuestion =
      directQuestion ?? allQuestions.find((q) => q.bucket === card.bucket);
    if (bucketQuestion) {
      card.linkedQuestionId = bucketQuestion.id;
    }
  }

  const briefSections = buildBriefSections(auditCards);
  const deliverablesChecklist = buildDeliverablesChecklist(
    submittedText,
    auditCards,
  );

  // Runtime Zero-Leakage Invariant Assertion: block any unconfirmed/unverified item
  // from ever entering the Deliverables Checklist.
  for (const item of deliverablesChecklist) {
    const prov = item.provenance as string;
    if (
      prov === "to_be_confirmed" ||
      (prov !== "confirmed_quote" && prov !== "confirmed_edited")
    ) {
      throw new Error(
        `Checklist invariant violation: unconfirmed item "${item.id}" attempted to enter deliverablesChecklist.`,
      );
    }
    if (
      item.provenance === "confirmed_quote" &&
      (!item.span ||
        !item.sourceQuote ||
        submittedText.slice(item.span.start, item.span.end) !== item.sourceQuote)
    ) {
      throw new Error(
        `Checklist invariant violation: quote-grounded item "${item.id}" failed verbatim slice verification.`,
      );
    }
  }

  const readiness = computeReadinessSummary({
    auditCards,
    briefSections,
    clientQuestions,
    overflowQuestions,
  });

  return {
    submittedText,
    highlights,
    auditCards,
    briefSections,
    deliverablesChecklist,
    clientQuestions,
    overflowQuestions,
    readiness,
  };
}
