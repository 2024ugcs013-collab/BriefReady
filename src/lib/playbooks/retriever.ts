import {
  DOMAIN_PLAYBOOKS,
  UNIVERSAL_PILLARS,
  getPlaybookByDomain,
} from "@/lib/playbooks/definitions";
import {
  PLAYBOOK_CONFIDENCE_THRESHOLD,
  type DomainScore,
  type PlaybookDefinition,
  type PlaybookDomain,
  type PlaybookRetrievalResult,
} from "@/types/briefready";

const STRONG_ANCHOR_SIGNALS = new Set<string>([
  // web_marketing
  "landing page",
  "company website",
  "company site",
  "marketing site",
  "marketing website",
  "business website",
  "portfolio",
  "brochure site",
  "agency website",
  // web_ecommerce
  "ecommerce",
  "e-commerce",
  "online store",
  "online shop",
  "storefront",
  "shopify",
  "woocommerce",
  "magento",
  // web_saas_app
  "saas",
  "web app",
  "webapp",
  "client portal",
  "multi-tenant",
  // design_branding
  "figma",
  "ui/ux",
  "brand kit",
  "brand identity",
  "brand guidelines",
  "design system",
]);

// Unambiguous domain platforms/categories that reliably indicate their domain even solo.
const DEFINITIVE_SOLO_ANCHORS = new Set<string>([
  "shopify",
  "woocommerce",
  "magento",
  "ecommerce",
  "e-commerce",
]);

const PROXIMITY_SIGNAL_PATTERNS: Readonly<Record<string, string>> = {
  "online shop": String.raw`online(?:\s+[a-z0-9-]+){0,2}\s+shop`,
  "online store": String.raw`online(?:\s+[a-z0-9-]+){0,2}\s+store`,
};

const CLAUSE_NEGATION_CUE_RE =
  /\b(?:no|not|without|never|neither|nor|exclude|excluding|skip|omit|avoid|don['’]t|do\s+not|doesn['’]t|does\s+not|won['’]t|will\s+not|isn['’]t|is\s+not|aren['’]t|are\s+not)\b/i;

const CLAUSE_CONTRAST_BREAK_RE = /\b(?:but|however|instead|just|only)\b/gi;

const SUFFIX_NEGATION_RE =
  /^\s+(?:is\s+|are\s+)?(?:not\s+needed|not\s+required|excluded|out\s+of\s+scope|skipped)\b/i;

const EXPLICIT_NEGATIVE_PHRASE_PREFIX_RE = /^(?:no|not|without)\b/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildSignalRegex(signal: string): RegExp {
  const customPattern = PROXIMITY_SIGNAL_PATTERNS[signal];
  if (customPattern) {
    return new RegExp(`(?<!\\w)${customPattern}(?!\\w)`, "gi");
  }
  const escaped = escapeRegExp(signal).replace(/\\ /g, "\\s+");
  return new RegExp(`(?<!\\w)${escaped}(?!\\w)`, "gi");
}

function isOccurrenceNegated(text: string, start: number, end: number): boolean {
  const lookbackStart = Math.max(0, start - 40);
  const lookback = text.slice(lookbackStart, start);
  let lastBreak = Math.max(
    lookback.lastIndexOf("\n"),
    lookback.lastIndexOf("."),
    lookback.lastIndexOf(","),
    lookback.lastIndexOf(";"),
    lookback.lastIndexOf("!"),
    lookback.lastIndexOf("?"),
  );

  CLAUSE_CONTRAST_BREAK_RE.lastIndex = 0;
  let contrastMatch: RegExpExecArray | null;
  while ((contrastMatch = CLAUSE_CONTRAST_BREAK_RE.exec(lookback)) !== null) {
    const contrastEnd = contrastMatch.index + contrastMatch[0].length;
    if (contrastEnd > lastBreak) {
      lastBreak = contrastEnd;
    }
  }

  const prefixClause = lastBreak >= 0 ? lookback.slice(lastBreak + 1) : lookback;

  if (CLAUSE_NEGATION_CUE_RE.test(prefixClause)) {
    return true;
  }

  const lookahead = text.slice(end, Math.min(text.length, end + 24));
  const nextBreak = lookahead.search(/[\n.,;!?]/);
  const suffixClause = nextBreak >= 0 ? lookahead.slice(0, nextBreak) : lookahead;

  return SUFFIX_NEGATION_RE.test(suffixClause);
}

interface SignalPresence {
  matched: boolean;
  negated: boolean;
}

function detectSignalPresence(text: string, signal: string): SignalPresence {
  const regex = buildSignalRegex(signal);
  let sawPositive = false;
  let sawNegated = false;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (isOccurrenceNegated(text, start, end)) {
      sawNegated = true;
    } else {
      sawPositive = true;
    }
  }

  return {
    matched: sawPositive,
    negated: !sawPositive && sawNegated,
  };
}

function scorePlaybook(text: string, playbook: PlaybookDefinition): DomainScore {
  const matchedSignals: string[] = [];
  const negatedSignals: string[] = [];

  for (const signal of playbook.positiveSignals) {
    const presence = detectSignalPresence(text, signal);
    if (presence.matched) {
      matchedSignals.push(signal);
    } else if (presence.negated) {
      negatedSignals.push(signal);
    }
  }

  let rawScore = 0;
  let usedFirstAnchor = false;
  let hasDefinitiveSoloAnchor = false;

  for (const signal of matchedSignals) {
    if (DEFINITIVE_SOLO_ANCHORS.has(signal)) {
      hasDefinitiveSoloAnchor = true;
    }
    if (STRONG_ANCHOR_SIGNALS.has(signal) && !usedFirstAnchor) {
      rawScore += 0.5;
      usedFirstAnchor = true;
    } else {
      rawScore += 0.28;
    }
  }

  let negativeHits = 0;
  let explicitRejection = false;

  for (const negSignal of playbook.negativeSignals) {
    if (EXPLICIT_NEGATIVE_PHRASE_PREFIX_RE.test(negSignal)) {
      if (buildSignalRegex(negSignal).test(text)) {
        negativeHits += 1;
        explicitRejection = true;
      }
      continue;
    }

    const presence = detectSignalPresence(text, negSignal);
    if (presence.matched) {
      negativeHits += 1;
    }
  }

  rawScore -= negativeHits * 0.3;
  rawScore -= negatedSignals.length * 0.15;

  if (explicitRejection) {
    rawScore = Math.min(rawScore, 0.35);
  }

  // Only allow definitive platform/domain anchors (e.g. Shopify, WooCommerce, e-commerce)
  // to clear the gate solo; generic single keywords stay capped below 0.75.
  if (matchedSignals.length === 1 && hasDefinitiveSoloAnchor && !explicitRejection && negativeHits === 0) {
    rawScore = Math.max(rawScore, 0.78);
  } else if (matchedSignals.length <= 1) {
    rawScore = Math.min(rawScore, 0.55);
  }

  const confidence = Math.round(Math.max(0, Math.min(1, rawScore)) * 100) / 100;

  return {
    domain: playbook.domain,
    confidence,
    matchedSignals,
    negatedSignals,
    retrievalMethod: "lexical",
  };
}

/**
 * Stage 3B: Confidence-Gated, Negation-Safe 2-Tier Playbook Retrieval.
 *
 * - Always returns the 5 Tier 1 Universal Pillars.
 * - Activates Tier 2 domain probes ONLY when a specialized playbook reaches
 *   confidence >= 0.75 (without negation); otherwise selects `general_software`
 *   with zero extra noise.
 */
export function retrievePlaybook(text: string): PlaybookRetrievalResult {
  const startedAt = performance.now();
  const normalized = text.trim();

  const candidateScores: DomainScore[] = DOMAIN_PLAYBOOKS.filter(
    (playbook) => playbook.domain !== "general_software",
  )
    .map((playbook) => scorePlaybook(normalized, playbook))
    .sort((a, b) => b.confidence - a.confidence);

  const topCandidate = candidateScores[0];
  const tier2Activated =
    topCandidate !== undefined &&
    topCandidate.confidence >= PLAYBOOK_CONFIDENCE_THRESHOLD;

  const selectedDomain: PlaybookDomain = tier2Activated
    ? topCandidate.domain
    : "general_software";
  const domainConfidence = topCandidate ? topCandidate.confidence : 0;
  const domainProbes = tier2Activated
    ? getPlaybookByDomain(selectedDomain).probes
    : [];

  const retrievalLatencyMs =
    Math.round((performance.now() - startedAt) * 100) / 100;

  return {
    universalPillars: [...UNIVERSAL_PILLARS],
    selectedDomain,
    domainConfidence,
    tier2Activated,
    domainProbes: [...domainProbes],
    candidateScores,
    retrievalLatencyMs,
  };
}
