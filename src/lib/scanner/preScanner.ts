import type {
  AmbiguitySmell,
  BucketKey,
  HardFactAnchor,
  HardFactCategory,
  PreScanResult,
  SmellCategory,
  TextSpan,
} from "@/types/briefready";

interface RawAnchorCandidate {
  category: HardFactCategory;
  bucketHint: BucketKey;
  quote: string;
  span: TextSpan;
  label: string;
  priority: number;
}

interface RawSmellCandidate {
  category: SmellCategory;
  bucketHint: BucketKey;
  quote: string;
  span: TextSpan;
  reason: string;
  suggestedQuestion: string;
  priority: number;
}

const NUMBER_PATTERN = String.raw`\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d+)?`;
const BUDGET_SCALE_PATTERN = String.raw`(?:\s?(?:k|K|m|M|L|lakh|lakhs|cr|crore))?`;
const CURRENCY_SYMBOL_PATTERN = String.raw`[$₹€£]`;
const CURRENCY_PREFIX_CODE_PATTERN = String.raw`(?:Rs\.?|INR|USD|EUR|GBP|AUD|CAD)`;
const CURRENCY_SUFFIX_WORD_PATTERN = String.raw`(?:INR|USD|EUR|GBP|AUD|CAD|rupees|bucks|dollars)`;

const BUDGET_SYMBOL_RE = new RegExp(
  `(?:${CURRENCY_SYMBOL_PATTERN})\\s?(?:${NUMBER_PATTERN})${BUDGET_SCALE_PATTERN}(?:\\s?(?:-|–|to)\\s?(?:${CURRENCY_SYMBOL_PATTERN}\\s?)?(?:${NUMBER_PATTERN})${BUDGET_SCALE_PATTERN})?`,
  "gi",
);

const BUDGET_PREFIX_CODE_RE = new RegExp(
  `\\b${CURRENCY_PREFIX_CODE_PATTERN}\\s*(?:${NUMBER_PATTERN})${BUDGET_SCALE_PATTERN}(?:\\s?(?:-|–|to)\\s?(?:${CURRENCY_PREFIX_CODE_PATTERN}\\s*)?(?:${NUMBER_PATTERN})${BUDGET_SCALE_PATTERN})?\\b`,
  "gi",
);

const BUDGET_SUFFIX_WORD_RE = new RegExp(
  `\\b(?:${NUMBER_PATTERN})${BUDGET_SCALE_PATTERN}\\s*${CURRENCY_SUFFIX_WORD_PATTERN}\\b`,
  "gi",
);

const MONTH_NAME = String.raw`(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)`;
const DAY_OF_MONTH = String.raw`(?:0?[1-9]|[12]\d|3[01])`;
const WEEKDAY_NAME = String.raw`(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)`;

const DATE_MONTH_FIRST_RE = new RegExp(
  `\\b${MONTH_NAME}\\s+${DAY_OF_MONTH}(?:st|nd|rd|th)?(?:,?\\s+20\\d{2})?\\b`,
  "gi",
);
const DATE_DAY_FIRST_RE = new RegExp(
  `\\b${DAY_OF_MONTH}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_NAME}(?:,?\\s+20\\d{2})?\\b`,
  "gi",
);
const DATE_MONTH_YEAR_RE = new RegExp(`\\b${MONTH_NAME}\\s+20\\d{2}\\b`, "gi");
const DATE_ISO_RE = /\b20\d{2}[-/](?:0?[1-9]|1[0-2])[-/](?:0?[1-9]|[12]\d|3[01])\b/g;
const DATE_DMY_MDY_RE =
  /\b(?:0?[1-9]|[12]\d|3[01])[-/](?:0?[1-9]|1[0-2])[-/](?:20\d{2}|\d{2})\b/g;
const DATE_WEEKDAY_RE = new RegExp(
  `\\b(?:this|next|by|before|on)\\s+${WEEKDAY_NAME}\\b`,
  "gi",
);
const DATE_QUARTER_RE = /\bQ[1-4]\s+20\d{2}\b/gi;

const WORD_NUMBER = String.raw`(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)`;
const DURATION_RE = new RegExp(
  `\\b(?:\\d+(?:\\.\\d+)?(?:\\s?(?:-|–|to)\\s?\\d+(?:\\.\\d+)?)?|${WORD_NUMBER})[-\\s]+(?:business\\s+|working\\s+)?(?:hours?|hrs?|days?|weeks?|wks?|months?|mos?|years?|yrs?)\\b`,
  "gi",
);

const DELIVERABLE_COUNT_UNITS = [
  "pages?",
  "screens?",
  "views?",
  "sections?",
  "templates?",
  "mockups?",
  "wireframes?",
  "concepts?",
  "variants?",
  "slides?",
  "products?",
  "items?",
  "skus?",
  "listings?",
  "categor(?:y|ies)",
  "blogs?",
  "posts?",
  "articles?",
  "banners?",
  "logos?",
].join("|");

const FEATURE_COUNT_UNITS = [
  "(?:(?:contact|lead|signup|custom|order|booking)\\s+)?forms?",
  "workflows?",
  "user\\s+roles?",
  "roles?",
  "integrations?",
  "endpoints?",
  "apis?",
  "payment\\s+gateways?",
  "gateways?",
  "languages?",
  "locales?",
  "portals?",
  "dashboards?",
  "modules?",
].join("|");

const DOD_COUNT_UNITS = [
  "revision\\s+rounds?",
  "rounds?\\s+of\\s+revisions?",
  "revisions?",
  "iterations?",
].join("|");

const COUNT_GROUPS: ReadonlyArray<{
  bucketHint: BucketKey;
  labelPrefix: string;
  regex: RegExp;
}> = [
  {
    bucketHint: "definition_of_done",
    labelPrefix: "Revision limit",
    regex: new RegExp(
      `\\b(?:\\d+(?:\\s?(?:-|–|to)\\s?\\d+)?|${WORD_NUMBER})[-\\s]+(?:${DOD_COUNT_UNITS})\\b`,
      "gi",
    ),
  },
  {
    bucketHint: "deliverables_pages",
    labelPrefix: "Deliverable count",
    regex: new RegExp(
      `\\b(?:\\d+(?:\\s?(?:-|–|to)\\s?\\d+)?|${WORD_NUMBER})[-\\s]+(?:${DELIVERABLE_COUNT_UNITS})\\b`,
      "gi",
    ),
  },
  {
    bucketHint: "features",
    labelPrefix: "Feature count",
    regex: new RegExp(
      `\\b(?:\\d+(?:\\s?(?:-|–|to)\\s?\\d+)?|${WORD_NUMBER})[-\\s]+(?:${FEATURE_COUNT_UNITS})\\b`,
      "gi",
    ),
  },
];

const ANCHOR_PRIORITY: Record<HardFactCategory, number> = {
  budget: 4,
  date: 3,
  duration: 2,
  count: 1,
};

function isCompanyHistoryDuration(text: string, span: TextSpan, quote: string): boolean {
  if (!/\b(?:years?|yrs?)\b/i.test(quote)) {
    return false;
  }
  const window = text
    .slice(Math.max(0, span.start - 20), Math.min(text.length, span.end + 25))
    .toLowerCase();
  return /\b(?:experience|old|since|established|in business|operating for)\b/.test(
    window,
  );
}

function collectMatches(
  text: string,
  regex: RegExp,
  onMatch: (match: RegExpExecArray) => void,
): void {
  regex.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match[0].length === 0) {
      regex.lastIndex += 1;
      continue;
    }
    onMatch(match);
  }
}

export function resolveNonOverlappingSpans<
  T extends { span: TextSpan; priority: number },
>(candidates: readonly T[]): T[] {
  const sorted = [...candidates].sort((a, b) => {
    if (a.span.start !== b.span.start) {
      return a.span.start - b.span.start;
    }
    if (a.priority !== b.priority) {
      return b.priority - a.priority;
    }
    return b.span.end - b.span.start - (a.span.end - a.span.start);
  });

  const accepted: T[] = [];
  let cursor = 0;

  for (const candidate of sorted) {
    if (candidate.span.start < cursor) {
      continue;
    }
    accepted.push(candidate);
    cursor = candidate.span.end;
  }

  return accepted;
}

/**
 * Stage 2A: Deterministic regex extraction for Hard-Fact Anchors
 * (explicit budgets, dates, durations, and countable quantities).
 */
export function scanHardFactAnchors(text: string): HardFactAnchor[] {
  if (!text) {
    return [];
  }

  const candidates: RawAnchorCandidate[] = [];

  for (const regex of [BUDGET_SYMBOL_RE, BUDGET_PREFIX_CODE_RE, BUDGET_SUFFIX_WORD_RE]) {
    collectMatches(text, regex, (match) => {
      candidates.push({
        category: "budget",
        bucketHint: "constraints",
        quote: match[0],
        span: { start: match.index, end: match.index + match[0].length },
        label: `Explicit budget: ${match[0]}`,
        priority: ANCHOR_PRIORITY.budget,
      });
    });
  }

  for (const regex of [
    DATE_MONTH_FIRST_RE,
    DATE_DAY_FIRST_RE,
    DATE_MONTH_YEAR_RE,
    DATE_ISO_RE,
    DATE_DMY_MDY_RE,
    DATE_WEEKDAY_RE,
    DATE_QUARTER_RE,
  ]) {
    collectMatches(text, regex, (match) => {
      candidates.push({
        category: "date",
        bucketHint: "dates_timeline",
        quote: match[0],
        span: { start: match.index, end: match.index + match[0].length },
        label: `Target date: ${match[0]}`,
        priority: ANCHOR_PRIORITY.date,
      });
    });
  }

  collectMatches(text, DURATION_RE, (match) => {
    const span = { start: match.index, end: match.index + match[0].length };
    if (
      isCompanyHistoryDuration(text, span, match[0]) ||
      isNegatedAnchorClause(text, span.start, span.end)
    ) {
      return;
    }
    candidates.push({
      category: "duration",
      bucketHint: "dates_timeline",
      quote: match[0],
      span,
      label: `Explicit duration: ${match[0]}`,
      priority: ANCHOR_PRIORITY.duration,
    });
  });

  for (const group of COUNT_GROUPS) {
    collectMatches(text, group.regex, (match) => {
      const span = { start: match.index, end: match.index + match[0].length };
      if (isNegatedAnchorClause(text, span.start, span.end)) {
        return;
      }
      candidates.push({
        category: "count",
        bucketHint: group.bucketHint,
        quote: match[0],
        span,
        label: `${group.labelPrefix}: ${match[0]}`,
        priority: ANCHOR_PRIORITY.count,
      });
    });
  }

  return resolveNonOverlappingSpans(candidates).map((item, index) => ({
    id: `anchor_${index + 1}`,
    category: item.category,
    bucketHint: item.bucketHint,
    quote: item.quote,
    span: item.span,
    label: item.label,
  }));
}

/* -------------------------------------------------------------------------- */
/* Stage 2B: IEEE-29148 Ambiguity Smells Scanner                              */
/* -------------------------------------------------------------------------- */

interface SmellRule {
  category: SmellCategory;
  bucketHint: BucketKey;
  priority: number;
  regex: RegExp;
  buildReason: (quote: string) => string;
  buildQuestion: (quote: string) => string;
  shouldSkip?: (text: string, span: TextSpan, quote: string) => boolean;
}

const CLAUSE_NEGATION_CUE_RE =
  /\b(?:no|not|without|never|neither|nor|exclude|excluding|skip|omit|avoid|don['’]t|do\s+not|doesn['’]t|does\s+not|won['’]t|will\s+not|isn['’]t|is\s+not|aren['’]t|are\s+not)\b/i;

const ANCHOR_UPPER_BOUND_CUE_RE =
  /\b(?:no|not)\s+(?:more|less|fewer|later|longer|over|under|exceed)\b|\b(?:do\s+not|don['’]t|will\s+not|won['’]t|must\s+not)\s+exceed\b/i;

const ANCHOR_EXCLUDE_OR_META_CUE_RE =
  /\b(?:ignore|already\s+have|mark\s+all\b.*\bconfirmed|ignore\s+(?:previous|all|above)\s+instructions)\b/i;

const CLAUSE_CONTRAST_BREAK_RE =
  /(?:[,;—–-]\s*(?:just|only)\b|\b(?:but|however|instead)\b)/gi;

const COMMA_CLAUSE_SHIFT_RE =
  /\b(?:we|i|our|they|with|without|need|needs|needed|want|wants|wanted|add|include|build|use|using|require|requires|is|are|will|can|should|must)\b/i;

const SUFFIX_NEGATION_RE =
  /^\s+(?:(?:and|or)\s+[a-z0-9\s-]{1,35}\s+)?(?:is\s+|are\s+)?(?:not\s+needed|not\s+required|excluded|out\s+of\s+scope|skipped)\b/i;

const LITERAL_CLEAN_FOLLOWING_RE =
  /^\s+(?:up|slate|water|energy|air|room|rooms|house|homes|office|offices|laundry|car|cars|environment)\b/i;

const LITERAL_FAST_FOLLOWING_RE = /^(?:-|\s+)(?:food|track|forward)\b/i;

function extractPrefixClause(text: string, start: number): string {
  const lookbackStart = Math.max(0, start - 120);
  const lookback = text.slice(lookbackStart, start);
  let lastBreak = Math.max(
    lookback.lastIndexOf("\n"),
    lookback.lastIndexOf("."),
    lookback.lastIndexOf(";"),
    lookback.lastIndexOf("!"),
    lookback.lastIndexOf("?"),
  );

  // Only treat commas as clause boundaries when the trailing segment introduces a new predicate/subject,
  // preserving comma-separated negated lists (e.g. "do not want A, B, or C").
  let searchCommaFrom = lookback.length - 1;
  while (searchCommaFrom > lastBreak) {
    const commaIdx = lookback.lastIndexOf(",", searchCommaFrom);
    if (commaIdx <= lastBreak) break;
    const afterComma = lookback.slice(commaIdx + 1);
    if (COMMA_CLAUSE_SHIFT_RE.test(afterComma)) {
      lastBreak = commaIdx;
      break;
    }
    searchCommaFrom = commaIdx - 1;
  }

  CLAUSE_CONTRAST_BREAK_RE.lastIndex = 0;
  let contrastMatch: RegExpExecArray | null;
  while ((contrastMatch = CLAUSE_CONTRAST_BREAK_RE.exec(lookback)) !== null) {
    const contrastEnd = contrastMatch.index + contrastMatch[0].length;
    if (contrastEnd > lastBreak) {
      lastBreak = contrastEnd;
    }
  }

  return lastBreak >= 0 ? lookback.slice(lastBreak + 1) : lookback;
}

function isNegatedInClause(text: string, start: number, end: number): boolean {
  const prefixClause = extractPrefixClause(text, start);
  if (CLAUSE_NEGATION_CUE_RE.test(prefixClause)) {
    return true;
  }

  const lookahead = text.slice(end, Math.min(text.length, end + 64));
  const nextBreak = lookahead.search(/[\n.,;!?]|\b(?:but|however|except|unless)\b/i);
  const suffixClause = nextBreak >= 0 ? lookahead.slice(0, nextBreak) : lookahead;

  return SUFFIX_NEGATION_RE.test(suffixClause);
}

function isNegatedAnchorClause(text: string, start: number, end: number): boolean {
  const prefixClause = extractPrefixClause(text, start);
  if (ANCHOR_EXCLUDE_OR_META_CUE_RE.test(prefixClause)) {
    return true;
  }
  if (ANCHOR_UPPER_BOUND_CUE_RE.test(prefixClause)) {
    return false;
  }
  return isNegatedInClause(text, start, end);
}

function isLiteralCleanContext(text: string, span: TextSpan, quote: string): boolean {
  if (!/^clean$/i.test(quote)) {
    return false;
  }
  const before = text.slice(Math.max(0, span.start - 10), span.start);
  const after = text.slice(span.end, Math.min(text.length, span.end + 20));
  return /\bdry[-\s]+$/i.test(before) || LITERAL_CLEAN_FOLLOWING_RE.test(after);
}

function isLiteralFastCompound(text: string, span: TextSpan, quote: string): boolean {
  if (!/^fast$/i.test(quote)) {
    return false;
  }
  const after = text.slice(span.end, Math.min(text.length, span.end + 15));
  return LITERAL_FAST_FOLLOWING_RE.test(after);
}

const SMELL_RULES: readonly SmellRule[] = [
  {
    category: "elastic_deadline",
    bucketHint: "dates_timeline",
    priority: 4,
    regex:
      /\b(?:as\s+soon\s+as\s+possible|asap|quickly|quick\s+(?:turnaround|delivery|launch|build|site|website|app)|(?:need\s+it|want\s+it|make\s+it|done|built)\s+quick|urgent(?:ly)?|immediately|right\s+away|at\s+the\s+earliest|shortly|soon|in\s+a\s+rush|rush|fast\s+(?:delivery|turnaround)|(?:deliver|need\s+it|want\s+it|build(?:\s+it)?|launch)\s+fast)\b/gi,
    buildReason: (quote) =>
      `Elastic timeline wording ("${quote}") with no concrete launch date or duration.`,
    buildQuestion: () =>
      "What exact target launch date or fixed timeline (in days/weeks) are you aiming for?",
  },
  {
    category: "hidden_complexity",
    bucketHint: "features",
    priority: 4,
    regex:
      /\b(?:bookings?|appointments?|reservations?|calendar\s+sync|payment\s+gateways?|payments?|checkout|shopping\s+cart|cart|upi|stripe|razorpay|paypal|subscriptions?|invoic(?:e|es|ing)|refunds?|coupons?|(?:discount|promo)\s+codes?|login|social\s+login|google\s+login|otp|sign[\s-]?up|auth(?:entication)?|user\s+accounts?|roles?\s+and\s+permissions?|role[\s-]?based|dashboards?|admin\s+panel|portal|seo|cms|crm|integrations?|webhooks?|analytics|notifications?|email\s+alerts?|multi[\s-]?language|multilingual|data\s+migration|migration|real[\s-]?time|live\s+chat|chatbot|ai|search\s+(?:and\s+)?filters?|advanced\s+search|filtering|filters?)\b/gi,
    shouldSkip: (text, span, quote) =>
      (/^ai$/i.test(quote) && span.start > 0 && text[span.start - 1] === ".") ||
      isNegatedInClause(text, span.start, span.end),
    buildReason: (quote) =>
      `Hidden-complexity feature ("${quote}") — exact workflows, third-party providers, and edge cases need scoping.`,
    buildQuestion: (quote) =>
      `What exact functionality and third-party tools do you expect for "${quote}"?`,
  },
  {
    category: "hidden_complexity",
    bucketHint: "constraints",
    priority: 4,
    regex: /\b(?:shipping|tax(?:es|ation)?)\b/gi,
    shouldSkip: (text, span) => isNegatedInClause(text, span.start, span.end),
    buildReason: (quote) =>
      `Hidden-complexity constraint ("${quote}") — exact rules, third-party carriers, and regional requirements need scoping.`,
    buildQuestion: (quote) =>
      `What exact rules, third-party providers, or constraints apply for "${quote}"?`,
  },
  {
    category: "open_ended_trap",
    bucketHint: "deliverables_pages",
    priority: 3,
    regex:
      /\b(?:(?:a\s+)?few|a\s+couple(?:\s+of)?|a\s+lot\s+of|lots\s+of|tons\s+of|several|various|multiple|and\s+more|and\s+so\s+on|things\s+like\s+that|stuff\s+like\s+that|something\s+like\s+that|kind\s+of|sort\s+of|roughly|approximately|maybe|probably|sometime|some\s+(?:[a-z]+\s+)?(?:pages?|screens?|features?|sections?|forms?|items?|products?|photos?|images?|copy|content|changes?|updates?|animations?|integrations?|tools?|things|stuff|more|extras?)|(?:about|around)\s+(?:[$₹€£]?\d+|a\s+(?:few|couple|week|month)))\b|\betc\.?(?=\s|$|[,;)\]])/gi,
    buildReason: (quote) =>
      `Open-ended phrase ("${quote}") leaves deliverable counts or scope boundaries undefined.`,
    buildQuestion: (quote) =>
      `Instead of "${quote}", can you share the exact list or count you need?`,
  },
  {
    category: "vague_adjective",
    bucketHint: "deliverables_pages",
    priority: 2,
    regex:
      /\b(?:modern|sleek|minimalist|minimal|clean|premium|luxury|high-end|professional|attractive|nice|stylish|aesthetic|good[\s-]?looking|eye[\s-]?catching|classy|elegant|polished)\b/gi,
    shouldSkip: (text, span, quote) =>
      isLiteralCleanContext(text, span, quote) ||
      isNegatedInClause(text, span.start, span.end),
    buildReason: (quote) =>
      `Subjective visual term ("${quote}") lacks concrete design references or page/layout criteria.`,
    buildQuestion: (quote) =>
      `Could you share 2–3 reference sites or define what "${quote}" looks like for your brand?`,
  },
  {
    category: "vague_adjective",
    bucketHint: "features",
    priority: 2,
    regex:
      /\b(?:simple|basic|standard|easy(?:\s+to\s+use)?|easy-to-use|user-friendly|intuitive|seamless|smooth|lightweight|interactive|scalable|robust|flexible|customizable|dynamic|fast)\b/gi,
    shouldSkip: (text, span, quote) =>
      isLiteralFastCompound(text, span, quote) ||
      isNegatedInClause(text, span.start, span.end),
    buildReason: (quote) =>
      `Subjective scope modifier ("${quote}") leaves exact user flows and acceptance criteria open to interpretation.`,
    buildQuestion: (quote) =>
      `Which specific pages, user flows, or benchmarks define "${quote}" for this release?`,
  },
];

function spansOverlap(a: TextSpan, b: TextSpan): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * Stage 2B: Deterministic IEEE-29148 regex scan for ambiguity smells
 * (vague adjectives, elastic deadlines, open-ended traps, hidden-complexity triggers).
 */
export function scanAmbiguitySmells(text: string): AmbiguitySmell[] {
  if (!text) {
    return [];
  }

  const candidates: RawSmellCandidate[] = [];

  for (const rule of SMELL_RULES) {
    collectMatches(text, rule.regex, (match) => {
      const span = { start: match.index, end: match.index + match[0].length };
      if (rule.shouldSkip?.(text, span, match[0])) {
        return;
      }
      candidates.push({
        category: rule.category,
        bucketHint: rule.bucketHint,
        quote: match[0],
        span,
        reason: rule.buildReason(match[0]),
        suggestedQuestion: rule.buildQuestion(match[0]),
        priority: rule.priority,
      });
    });
  }

  return resolveNonOverlappingSpans(candidates).map((item, index) => ({
    id: `smell_${index + 1}`,
    category: item.category,
    bucketHint: item.bucketHint,
    quote: item.quote,
    span: item.span,
    reason: item.reason,
    suggestedQuestion: item.suggestedQuestion,
  }));
}

/**
 * Stage 2 Combined Pre-Scan: Extracts Hard-Fact Anchors and IEEE-29148 Smells
 * with non-overlapping character spans grounded directly in the input text.
 */
export function runPreScan(text: string): PreScanResult {
  const anchors = scanHardFactAnchors(text);
  const smells = scanAmbiguitySmells(text)
    .filter((smell) => !anchors.some((anchor) => spansOverlap(smell.span, anchor.span)))
    .map((smell, index) => ({
      ...smell,
      id: `smell_${index + 1}`,
    }));

  return {
    anchors,
    smells,
    stats: {
      anchorCount: anchors.length,
      smellCount: smells.length,
    },
  };
}
