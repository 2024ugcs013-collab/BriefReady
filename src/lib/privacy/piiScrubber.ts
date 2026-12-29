import type {
  AuditResponse,
  CompiledWorkspace,
  PiiReplacement,
  PiiTokenKind,
  PreScanResult,
  PrivacyScrubResult,
  TextSpan,
  VerifiedAuditResult,
  VerifiedItem,
} from "@/types/briefready";

interface CandidateMatch {
  kind: PiiTokenKind;
  start: number;
  end: number;
  originalValue: string;
}

const EMAIL_RE =
  /(?<![\w.%+$-])[a-zA-Z0-9][a-zA-Z0-9._%+$-]*@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;

// Matches explicit http(s)://, www. domains, unambiguous web gTLDs / multi-label ccTLDs,
// and path-bearing extension/ccTLD domains (so "sign.in", "log.in", "built.in",
// "page.in Figma", "logo.ai", and "app.dev" without scheme or URL path are preserved).
const EXPLICIT_URL_RE = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const WWW_URL_RE =
  /\bwww\.[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+(?:\/[^\s<>"'`]*)?(?=$|[/?#\s<>"'`,.;:!?)\]])/gi;
const BARE_WEB_TLD_URL_RE =
  /(?<![@.\w/])(?:[a-zA-Z0-9-]+\.)+(?:com\.au|co\.(?:in|uk)|org\.uk|com|org|net|shop|store|xyz)(?:\/[^\s<>"'`]*)?(?=$|[/?#\s<>"'`,.;:!?)\]])/gi;
const PATH_EXTENSION_TLD_URL_RE =
  /(?<![@.\w/])(?:[a-zA-Z0-9-]+\.)+(?:in|us|co|uk|ca|au|de|io|app|dev|ai|me)\/[^\s<>"'`]*/gi;

// Matches international (+), parenthesized area code, STD landlines (080-23456789),
// separator-grouped numbers, 11-digit leading-0 mobiles, or 10-digit mobiles.
const PHONE_RE =
  /(?<![\w$₹€£#])(?:\+\d{1,3}(?:[\s.-]?\(?\d{2,5}\)?){1,4}|\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{4}|0\d{2,4}[\s.-]\d{6,8}|\d{3,5}[\s.-]\d{3,5}(?:[\s.-]\d{3,5})?|0[6-9]\d{9}|[6-9]\d{9})(?!\w)/g;

const KIND_PRIORITY: Record<PiiTokenKind, number> = {
  URL: 3,
  EMAIL: 2,
  PHONE: 1,
};

const TRAILING_URL_PUNCTUATION = new Set([".", ",", ";", ":", "!", "?", "'", '"']);

function trimUrlTrailingPunctuation(rawUrl: string): string {
  let end = rawUrl.length;

  while (end > 0) {
    const ch = rawUrl[end - 1];
    if (!ch) break;

    if (TRAILING_URL_PUNCTUATION.has(ch)) {
      end -= 1;
      continue;
    }

    if (ch === ")" || ch === "]") {
      const openChar = ch === ")" ? "(" : "[";
      const slice = rawUrl.slice(0, end);
      const opens = slice.split(openChar).length - 1;
      const closes = slice.split(ch).length - 1;
      if (closes > opens) {
        end -= 1;
        continue;
      }
    }

    break;
  }

  return rawUrl.slice(0, end);
}

function isLikelyPhoneNumber(rawMatch: string, fullText: string, start: number): boolean {
  const prefixSlice = fullText.slice(Math.max(0, start - 6), start).toLowerCase();
  if (/(?:[$₹€£#]|rs\.?|inr|usd|eur|gbp|aud|cad)\s*$/i.test(prefixSlice)) {
    return false;
  }

  const digits = rawMatch.replace(/\D/g, "");
  const hasIntlOrParens = rawMatch.startsWith("+") || rawMatch.includes("(");

  if (hasIntlOrParens) {
    return digits.length >= 7 && digits.length <= 15;
  }

  // Require at least 10 digits without international/area-code markers so
  // ranges/dates like "2025-2026", "5000-8000", or "2026-12-29" are never masked.
  return digits.length >= 10 && digits.length <= 15;
}

function collectCandidates(text: string): CandidateMatch[] {
  const candidates: CandidateMatch[] = [];

  for (const regex of [
    EXPLICIT_URL_RE,
    WWW_URL_RE,
    BARE_WEB_TLD_URL_RE,
    PATH_EXTENSION_TLD_URL_RE,
  ]) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      const cleaned = trimUrlTrailingPunctuation(match[0]);
      if (cleaned.length > 0) {
        candidates.push({
          kind: "URL",
          start: match.index,
          end: match.index + cleaned.length,
          originalValue: cleaned,
        });
      }
    }
  }

  EMAIL_RE.lastIndex = 0;
  let emailMatch: RegExpExecArray | null;
  while ((emailMatch = EMAIL_RE.exec(text)) !== null) {
    candidates.push({
      kind: "EMAIL",
      start: emailMatch.index,
      end: emailMatch.index + emailMatch[0].length,
      originalValue: emailMatch[0],
    });
  }

  PHONE_RE.lastIndex = 0;
  let phoneMatch: RegExpExecArray | null;
  while ((phoneMatch = PHONE_RE.exec(text)) !== null) {
    if (isLikelyPhoneNumber(phoneMatch[0], text, phoneMatch.index)) {
      candidates.push({
        kind: "PHONE",
        start: phoneMatch.index,
        end: phoneMatch.index + phoneMatch[0].length,
        originalValue: phoneMatch[0],
      });
    }
  }

  return candidates;
}

function selectNonOverlappingMatches(candidates: CandidateMatch[]): CandidateMatch[] {
  const sorted = [...candidates].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    const lenDiff = b.end - b.start - (a.end - a.start);
    if (lenDiff !== 0) return lenDiff;
    return KIND_PRIORITY[b.kind] - KIND_PRIORITY[a.kind];
  });

  const accepted: CandidateMatch[] = [];
  let cursor = 0;

  for (const candidate of sorted) {
    if (candidate.start < cursor) {
      continue;
    }
    accepted.push(candidate);
    cursor = candidate.end;
  }

  return accepted;
}

function allocateToken(
  kind: PiiTokenKind,
  originalValue: string,
  sourceText: string,
  valueToToken: Map<string, string>,
  counters: Record<PiiTokenKind, number>,
): string {
  const mapKey = `${kind}:${originalValue}`;
  const existing = valueToToken.get(mapKey);
  if (existing) {
    return existing;
  }

  let candidateToken: string;
  do {
    counters[kind] += 1;
    candidateToken = `[${kind}_${counters[kind]}]`;
  } while (sourceText.includes(candidateToken));

  valueToToken.set(mapKey, candidateToken);
  return candidateToken;
}

/**
 * Round 3 Offset-Safe Pre-AI PII Scrubber:
 * Masks emails, phone numbers, and URLs into reversible placeholder tokens
 * (`[EMAIL_1]`, `[PHONE_1]`, `[URL_1]`) without touching proper nouns or brand names.
 */
export function scrubPii(text: string): PrivacyScrubResult {
  if (!text) {
    return {
      scrubbedText: "",
      replacements: [],
      countByKind: { EMAIL: 0, PHONE: 0, URL: 0 },
    };
  }

  const matches = selectNonOverlappingMatches(collectCandidates(text));
  const valueToToken = new Map<string, string>();
  const counters: Record<PiiTokenKind, number> = { EMAIL: 0, PHONE: 0, URL: 0 };
  const countByKind: Record<PiiTokenKind, number> = { EMAIL: 0, PHONE: 0, URL: 0 };
  const replacements: PiiReplacement[] = [];

  let cursor = 0;
  let scrubbedText = "";

  for (const match of matches) {
    const token = allocateToken(
      match.kind,
      match.originalValue,
      text,
      valueToToken,
      counters,
    );

    scrubbedText += text.slice(cursor, match.start) + token;
    cursor = match.end;
    countByKind[match.kind] += 1;

    replacements.push({
      token,
      kind: match.kind,
      originalValue: match.originalValue,
      start: match.start,
      end: match.end,
    });
  }

  scrubbedText += text.slice(cursor);

  return {
    scrubbedText,
    replacements,
    countByKind,
  };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Restores masked `[EMAIL_n]`, `[PHONE_n]`, and `[URL_n]` tokens back to their
 * original values in memory without mutating unrelated text.
 */
export function restorePii(
  text: string,
  replacements: readonly PiiReplacement[],
): string {
  if (!text || replacements.length === 0) {
    return text;
  }

  const tokenMap = new Map<string, string>();
  for (const entry of replacements) {
    if (!tokenMap.has(entry.token)) {
      tokenMap.set(entry.token, entry.originalValue);
    }
  }

  if (tokenMap.size === 0) {
    return text;
  }

  const pattern = new RegExp(
    Array.from(tokenMap.keys(), escapeRegExp).join("|"),
    "g",
  );

  return text.replace(pattern, (matchedToken) => {
    return tokenMap.get(matchedToken) ?? matchedToken;
  });
}

function buildRestorationIndexMap(
  scrubbedText: string,
  tokenMap: ReadonlyMap<string, string>,
): { restoredText: string; indexMap: number[] } {
  const indexMap = new Array<number>(scrubbedText.length + 1).fill(0);
  if (tokenMap.size === 0) {
    for (let i = 0; i <= scrubbedText.length; i += 1) {
      indexMap[i] = i;
    }
    return { restoredText: scrubbedText, indexMap };
  }

  const pattern = new RegExp(
    Array.from(tokenMap.keys(), escapeRegExp).join("|"),
    "g",
  );

  let scrubPos = 0;
  let restoredPos = 0;
  let restoredText = "";
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(scrubbedText)) !== null) {
    const matchStart = match.index;
    const matchEnd = matchStart + match[0].length;
    const replacement = tokenMap.get(match[0]) ?? match[0];

    for (let i = scrubPos; i < matchStart; i += 1) {
      indexMap[i] = restoredPos + (i - scrubPos);
    }

    restoredText += scrubbedText.slice(scrubPos, matchStart) + replacement;
    restoredPos += matchStart - scrubPos;

    for (let i = matchStart; i < matchEnd; i += 1) {
      indexMap[i] = restoredPos;
    }

    restoredPos += replacement.length;
    scrubPos = matchEnd;
  }

  for (let i = scrubPos; i <= scrubbedText.length; i += 1) {
    indexMap[i] = restoredPos + (i - scrubPos);
  }
  restoredText += scrubbedText.slice(scrubPos);

  return { restoredText, indexMap };
}

function remapSpan(
  span: TextSpan | undefined,
  indexMap: readonly number[],
  maxLength: number,
): TextSpan | undefined {
  if (!span) return undefined;
  const clampedStart = Math.max(0, Math.min(indexMap.length - 1, span.start));
  const clampedEnd = Math.max(0, Math.min(indexMap.length - 1, span.end));
  const start = indexMap[clampedStart] ?? 0;
  const end = indexMap[clampedEnd] ?? maxLength;
  return start < end ? { start, end } : undefined;
}

/**
 * Restores masked PII tokens across a compiled workspace in browser memory
 * while remapping all `HighlightSpan` and `TextSpan` offsets so Left Pane
 * quote synchronization stays 100% aligned with the original un-scrubbed text.
 */
export function restoreWorkspacePii(
  workspace: CompiledWorkspace,
  replacements: readonly PiiReplacement[],
): CompiledWorkspace {
  if (replacements.length === 0) {
    return workspace;
  }

  const tokenMap = new Map<string, string>();
  for (const entry of replacements) {
    if (!tokenMap.has(entry.token)) {
      tokenMap.set(entry.token, entry.originalValue);
    }
  }

  if (tokenMap.size === 0) {
    return workspace;
  }

  const { restoredText, indexMap } = buildRestorationIndexMap(
    workspace.submittedText,
    tokenMap,
  );
  const maxLen = restoredText.length;

  return {
    ...workspace,
    submittedText: restoredText,
    highlights: workspace.highlights
      .map((hl) => {
        const span = remapSpan({ start: hl.start, end: hl.end }, indexMap, maxLen);
        if (!span) return null;
        return {
          ...hl,
          start: span.start,
          end: span.end,
          quote: restoredText.slice(span.start, span.end),
        };
      })
      .filter((hl): hl is NonNullable<typeof hl> => hl !== null),
    auditCards: workspace.auditCards.map((card) => {
      const { span: originalSpan, ...cardRest } = card;
      const span = remapSpan(originalSpan, indexMap, maxLen);
      return {
        ...cardRest,
        title: restorePii(card.title, replacements),
        ...(card.quote !== undefined
          ? {
              quote:
                span && !card.isContradiction
                  ? restoredText.slice(span.start, span.end)
                  : restorePii(card.quote, replacements),
            }
          : {}),
        ...(span !== undefined ? { span } : {}),
        ...(card.riskReason !== undefined
          ? { riskReason: restorePii(card.riskReason, replacements) }
          : {}),
      };
    }),
    briefSections: workspace.briefSections.map((section) => ({
      ...section,
      slots: section.slots.map((slot) => {
        const { span: originalSpan, ...slotRest } = slot;
        const span = remapSpan(originalSpan, indexMap, maxLen);
        return {
          ...slotRest,
          label: restorePii(slot.label, replacements),
          value: restorePii(slot.value, replacements),
          ...(slot.sourceQuote !== undefined
            ? {
                sourceQuote: span
                  ? restoredText.slice(span.start, span.end)
                  : restorePii(slot.sourceQuote, replacements),
              }
            : {}),
          ...(span !== undefined ? { span } : {}),
        };
      }),
    })),
    deliverablesChecklist: workspace.deliverablesChecklist.map((item) => {
      const { span: originalSpan, ...itemRest } = item;
      const span = remapSpan(originalSpan, indexMap, maxLen);
      return {
        ...itemRest,
        text: restorePii(item.text, replacements),
        ...(item.sourceQuote !== undefined
          ? {
              sourceQuote: span
                ? restoredText.slice(span.start, span.end)
                : restorePii(item.sourceQuote, replacements),
            }
          : {}),
        ...(span !== undefined ? { span } : {}),
      };
    }),
    clientQuestions: workspace.clientQuestions.map((q) => ({
      ...q,
      question: restorePii(q.question, replacements),
      ...(q.rationale !== undefined
        ? { rationale: restorePii(q.rationale, replacements) }
        : {}),
    })),
    overflowQuestions: workspace.overflowQuestions.map((q) => ({
      ...q,
      question: restorePii(q.question, replacements),
      ...(q.rationale !== undefined
        ? { rationale: restorePii(q.rationale, replacements) }
        : {}),
    })),
  };
}

function restoreVerifiedItemPii(
  item: VerifiedItem,
  restoredText: string,
  indexMap: readonly number[],
  maxLen: number,
  replacements: readonly PiiReplacement[],
): VerifiedItem | null {
  const span = remapSpan(item.span, indexMap, maxLen);
  if (!span) return null;
  const restoredSlice = restoredText.slice(span.start, span.end);
  return {
    ...item,
    summary: restorePii(item.summary, replacements),
    source_quote: restoredSlice,
    verifiedQuote: restoredSlice,
    span,
    ...(item.risk_reason !== undefined
      ? { risk_reason: restorePii(item.risk_reason, replacements) }
      : {}),
  };
}

/**
 * Restores masked PII tokens across the entire `AuditResponse` payload
 * (`normalizedInput`, `preScan`, `verification`, and compiled `workspace`)
 * so diagnostic pills, telemetry, and workspace tabs all match un-scrubbed text.
 */
export function restoreAuditResponsePii(
  response: AuditResponse,
  replacements: readonly PiiReplacement[],
): AuditResponse {
  if (replacements.length === 0) {
    return response;
  }

  const tokenMap = new Map<string, string>();
  for (const entry of replacements) {
    if (!tokenMap.has(entry.token)) {
      tokenMap.set(entry.token, entry.originalValue);
    }
  }
  if (tokenMap.size === 0) {
    return response;
  }

  const { restoredText, indexMap } = buildRestorationIndexMap(
    response.workspace.submittedText,
    tokenMap,
  );
  const maxLen = restoredText.length;
  const restoredWorkspace = restoreWorkspacePii(response.workspace, replacements);

  const anchors = response.preScan.anchors
    .map((anchor) => {
      const span = remapSpan(anchor.span, indexMap, maxLen);
      if (!span) return null;
      return {
        ...anchor,
        quote: restoredText.slice(span.start, span.end),
        label: restorePii(anchor.label, replacements),
        span,
      };
    })
    .filter((a): a is NonNullable<typeof a> => a !== null);

  const smells = response.preScan.smells
    .map((smell) => {
      const span = remapSpan(smell.span, indexMap, maxLen);
      if (!span) return null;
      return {
        ...smell,
        quote: restoredText.slice(span.start, span.end),
        reason: restorePii(smell.reason, replacements),
        suggestedQuestion: restorePii(smell.suggestedQuestion, replacements),
        span,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  const preScan: PreScanResult = {
    anchors,
    smells,
    stats: {
      anchorCount: anchors.length,
      smellCount: smells.length,
    },
  };

  const confirmedItems = response.verification.confirmedItems
    .map((item) =>
      restoreVerifiedItemPii(item, restoredText, indexMap, maxLen, replacements),
    )
    .filter((item): item is VerifiedItem => item !== null);
  const unclearItems = response.verification.unclearItems
    .map((item) =>
      restoreVerifiedItemPii(item, restoredText, indexMap, maxLen, replacements),
    )
    .filter((item): item is VerifiedItem => item !== null);

  const verification: VerifiedAuditResult = {
    ...response.verification,
    confirmedItems,
    unclearItems,
    contradictions: response.verification.contradictions
      .map((c) => {
        const spanA = remapSpan(c.spanA, indexMap, maxLen);
        const spanB = remapSpan(c.spanB, indexMap, maxLen);
        if (!spanA || !spanB) return null;
        return {
          ...c,
          summary: restorePii(c.summary, replacements),
          verifiedQuoteA: restoredText.slice(spanA.start, spanA.end),
          verifiedQuoteB: restoredText.slice(spanB.start, spanB.end),
          spanA,
          spanB,
          question: restorePii(c.question, replacements),
        };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null),
    missingItems: response.verification.missingItems.map((m) => ({
      ...m,
      label: restorePii(m.label, replacements),
      reason: restorePii(m.reason, replacements),
      question: restorePii(m.question, replacements),
    })),
    draftQuestions: response.verification.draftQuestions.map((q) => ({
      ...q,
      question: restorePii(q.question, replacements),
    })),
    interceptedHallucinations: response.verification.interceptedHallucinations.map(
      (h) => ({
        ...h,
        summary: restorePii(h.summary, replacements),
        attemptedQuote: restorePii(h.attemptedQuote, replacements),
      }),
    ),
  };

  const restoredRaw = restorePii(response.normalizedInput.rawText, replacements);
  return {
    ...response,
    normalizedInput: {
      rawText: restoredRaw,
      normalizedText: restoredWorkspace.submittedText,
      originalLength: restoredRaw.length,
      normalizedLength: restoredWorkspace.submittedText.length,
      wasTruncated: response.normalizedInput.wasTruncated,
    },
    preScan,
    verification,
    workspace: restoredWorkspace,
    transparency: {
      ...response.transparency,
      interceptedHallucinations: verification.interceptedHallucinations,
    },
  };
}
