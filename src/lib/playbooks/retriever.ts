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
  type TextSpan,
} from "@/types/briefready";

type SpecializedPlaybookDomain = Exclude<PlaybookDomain, "general_software">;

interface SemanticTermSpec {
  term: string;
  weight?: number;
}

interface SemanticClusterSpec {
  domain: SpecializedPlaybookDomain;
  cluster: string;
  terms: ReadonlyArray<string | SemanticTermSpec>;
}

const SEMANTIC_PROTOTYPE_NORM = Math.sqrt(3);

const SEMANTIC_CONCEPT_CLUSTERS: readonly SemanticClusterSpec[] = [
  // web_marketing
  {
    domain: "web_marketing",
    cluster: "mkt_site_type",
    terms: [
      "landing page",
      "company website",
      "company site",
      "corporate website",
      "corporate site",
      "business website",
      "marketing site",
      "marketing website",
      "portfolio",
      "brochure site",
      "brochure",
      "promotional",
      "webpage",
      "microsite",
      "agency website",
    ],
  },
  {
    domain: "web_marketing",
    cluster: "mkt_lead_gen",
    terms: [
      "contact form",
      "inquiry form",
      "enquiry form",
      "lead generation",
      "lead gen",
      "lead form",
      "request a quote",
      "quote form",
      "book a call",
      "consultation form",
    ],
  },
  {
    domain: "web_marketing",
    cluster: "mkt_social_proof",
    terms: [
      "testimonials",
      "customer reviews",
      "client reviews",
      "case studies",
      "hero section",
    ],
  },
  {
    domain: "web_marketing",
    cluster: "mkt_content_cms",
    terms: [
      "cms",
      "blog",
      "webflow",
      "wordpress",
      "framer",
      "sanity",
      "sitemap",
      "seo",
      "domain",
      "hosting",
    ],
  },
  // web_ecommerce
  {
    domain: "web_ecommerce",
    cluster: "ecom_storefront",
    terms: [
      "ecommerce",
      "e-commerce",
      "online store",
      "online shop",
      "online boutique",
      "boutique",
      "storefront",
      "marketplace",
      "merchandise",
      "retail store",
    ],
  },
  {
    domain: "web_ecommerce",
    cluster: "ecom_catalog",
    terms: [
      "products",
      "product catalog",
      "product catalogue",
      "sku",
      "skus",
      "inventory",
      "stock management",
      "variants",
    ],
  },
  {
    domain: "web_ecommerce",
    cluster: "ecom_cart_checkout",
    terms: [
      "shopping cart",
      "cart",
      "checkout",
      "add to cart",
      "buy online",
      "sell online",
    ],
  },
  {
    domain: "web_ecommerce",
    cluster: "ecom_payments",
    terms: [
      "upi",
      "razorpay",
      "stripe",
      "paypal",
      "cashfree",
      "cash on delivery",
      "cod",
      "refunds",
    ],
  },
  {
    domain: "web_ecommerce",
    cluster: "ecom_fulfillment",
    terms: [
      "shipping",
      "shiprocket",
      "delhivery",
      "courier",
      "orders",
      "gst",
      "tax",
      "invoices",
    ],
  },
  {
    domain: "web_ecommerce",
    cluster: "ecom_platform",
    terms: ["shopify", "woocommerce", "magento", "bigcommerce"],
  },
  // web_saas_app
  {
    domain: "web_saas_app",
    cluster: "saas_app_type",
    terms: [
      "saas",
      "web app",
      "webapp",
      "client portal",
      "patient portal",
      "booking portal",
      "multi-tenant",
      "crm",
    ],
  },
  {
    domain: "web_saas_app",
    cluster: "saas_dashboard_data",
    terms: [
      "dashboard",
      "admin panel",
      "data migration",
      "patient records",
      "reporting",
      "analytics",
    ],
  },
  {
    domain: "web_saas_app",
    cluster: "saas_auth_roles",
    terms: [
      "login",
      "signup",
      "authentication",
      "user roles",
      "role-based",
      "rbac",
      "permissions",
      "clinician accounts",
      "staff accounts",
      "oauth",
      "sso",
      "otp",
    ],
  },
  {
    domain: "web_saas_app",
    cluster: "saas_workflows",
    terms: [
      "booking",
      "appointments",
      "appointment",
      "scheduling",
      "calendar sync",
      "reservations",
      "notifications",
      "approvals",
      { term: "subscriptions", weight: 0.6 },
    ],
  },
  // design_branding
  {
    domain: "design_branding",
    cluster: "des_tools",
    terms: ["figma", "sketch", "adobe xd", "illustrator", "photoshop"],
  },
  {
    domain: "design_branding",
    cluster: "des_identity",
    terms: [
      "logo",
      "brand kit",
      "brand identity",
      "branding",
      "visual identity",
      "brand guidelines",
      "style guide",
      "design system",
      "pitch deck",
      "social media kit",
      "stationery",
      "packaging",
    ],
  },
  {
    domain: "design_branding",
    cluster: "des_screens",
    terms: [
      "ui/ux",
      "ui design",
      "ux design",
      "wireframe",
      "wireframes",
      "mockup",
      "mockups",
      "prototype",
      "illustrations",
    ],
  },
  {
    domain: "design_branding",
    cluster: "des_tokens_formats",
    terms: [
      "color palette",
      "color swatches",
      "swatches",
      "typography",
      "typeface",
      "svg",
      "adobe illustrator",
    ],
  },
];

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

const SIGNAL_REGEX_CACHE = new Map<string, RegExp>();

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getSignalRegex(signal: string): RegExp {
  const cached = SIGNAL_REGEX_CACHE.get(signal);
  if (cached) {
    cached.lastIndex = 0;
    return cached;
  }
  const customPattern = PROXIMITY_SIGNAL_PATTERNS[signal];
  const regex = customPattern
    ? new RegExp(`(?<!\\w)${customPattern}(?!\\w)`, "gi")
    : new RegExp(`(?<!\\w)${escapeRegExp(signal).replace(/\\ /g, "\\s+")}(?!\\w)`, "gi");
  SIGNAL_REGEX_CACHE.set(signal, regex);
  return regex;
}

function spansOverlap(a: TextSpan, b: TextSpan): boolean {
  return a.start < b.end && b.start < a.end;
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
  positiveSpans: TextSpan[];
}

function detectSignalPresence(text: string, signal: string): SignalPresence {
  const regex = getSignalRegex(signal);
  const positiveSpans: TextSpan[] = [];
  let sawNegated = false;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    const end = start + match[0].length;
    if (isOccurrenceNegated(text, start, end)) {
      sawNegated = true;
    } else {
      positiveSpans.push({ start, end });
    }
  }

  return {
    matched: positiveSpans.length > 0,
    negated: positiveSpans.length === 0 && sawNegated,
    positiveSpans,
  };
}

interface SemanticDomainMetrics {
  clusterWeights: Map<string, number>;
  distinctClusters: number;
  dotProduct: number;
}

function computeSemanticDomainMetrics(text: string): {
  byDomain: Map<SpecializedPlaybookDomain, SemanticDomainMetrics>;
  totalQueryEnergy: number;
} {
  const byDomain = new Map<SpecializedPlaybookDomain, SemanticDomainMetrics>();

  for (const spec of SEMANTIC_CONCEPT_CLUSTERS) {
    let bestWeight = 0;
    for (const rawTerm of spec.terms) {
      const term = typeof rawTerm === "string" ? rawTerm : rawTerm.term;
      const weight = typeof rawTerm === "string" ? 1 : (rawTerm.weight ?? 1);
      const presence = detectSignalPresence(text, term);
      if (presence.matched && weight > bestWeight) {
        bestWeight = weight;
      }
    }

    if (bestWeight <= 0) continue;

    let metrics = byDomain.get(spec.domain);
    if (!metrics) {
      metrics = {
        clusterWeights: new Map<string, number>(),
        distinctClusters: 0,
        dotProduct: 0,
      };
      byDomain.set(spec.domain, metrics);
    }
    const prevWeight = metrics.clusterWeights.get(spec.cluster) ?? 0;
    if (bestWeight > prevWeight) {
      metrics.clusterWeights.set(spec.cluster, bestWeight);
    }
  }

  let totalQueryEnergy = 0;
  for (const metrics of byDomain.values()) {
    metrics.distinctClusters = metrics.clusterWeights.size;
    let sum = 0;
    for (const w of metrics.clusterWeights.values()) {
      sum += w;
      totalQueryEnergy += w * w;
    }
    metrics.dotProduct = sum;
  }

  return { byDomain, totalQueryEnergy };
}

function scorePlaybook(
  text: string,
  playbook: PlaybookDefinition,
  semanticProfile: {
    byDomain: Map<SpecializedPlaybookDomain, SemanticDomainMetrics>;
    totalQueryEnergy: number;
  },
): DomainScore {
  const positiveCandidates: Array<{ signal: string; positiveSpans: TextSpan[] }> = [];
  const negatedSignals: string[] = [];

  for (const signal of playbook.positiveSignals) {
    const presence = detectSignalPresence(text, signal);
    if (presence.matched) {
      positiveCandidates.push({
        signal,
        positiveSpans: presence.positiveSpans,
      });
    } else if (presence.negated) {
      negatedSignals.push(signal);
    }
  }

  // Prioritize strong anchors and longer multi-word signals so sub-phrases
  // (e.g. "portal" inside "client portal", "cart" inside "shopping cart") never double-count.
  positiveCandidates.sort((a, b) => {
    const anchorDiff =
      Number(STRONG_ANCHOR_SIGNALS.has(b.signal)) -
      Number(STRONG_ANCHOR_SIGNALS.has(a.signal));
    if (anchorDiff !== 0) return anchorDiff;
    return b.signal.length - a.signal.length;
  });

  const matchedSignals: string[] = [];
  const occupiedPositiveSpans: TextSpan[] = [];
  for (const candidate of positiveCandidates) {
    const freeSpan = candidate.positiveSpans.find(
      (span) => !occupiedPositiveSpans.some((used) => spansOverlap(used, span)),
    );
    if (!freeSpan) {
      continue;
    }
    matchedSignals.push(candidate.signal);
    occupiedPositiveSpans.push(freeSpan);
  }

  let lexicalScore = 0;
  let usedFirstAnchor = false;
  let hasDefinitiveSoloAnchor = false;

  for (const signal of matchedSignals) {
    if (DEFINITIVE_SOLO_ANCHORS.has(signal)) {
      hasDefinitiveSoloAnchor = true;
    }
    if (STRONG_ANCHOR_SIGNALS.has(signal) && !usedFirstAnchor) {
      lexicalScore += 0.5;
      usedFirstAnchor = true;
    } else {
      lexicalScore += 0.28;
    }
  }

  let negativeHits = 0;
  let explicitRejection = false;

  for (const negSignal of playbook.negativeSignals) {
    if (EXPLICIT_NEGATIVE_PHRASE_PREFIX_RE.test(negSignal)) {
      if (getSignalRegex(negSignal).test(text)) {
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

  lexicalScore -= negativeHits * 0.3;
  lexicalScore -= negatedSignals.length * 0.15;

  if (explicitRejection) {
    lexicalScore = Math.min(lexicalScore, 0.35);
  }

  // Only allow definitive platform/domain anchors (e.g. Shopify, WooCommerce, e-commerce)
  // to clear the gate solo; generic single keywords stay capped below 0.75.
  if (matchedSignals.length === 1 && hasDefinitiveSoloAnchor && !explicitRejection && negativeHits === 0) {
    lexicalScore = Math.max(lexicalScore, 0.78);
  } else if (matchedSignals.length <= 1) {
    lexicalScore = Math.min(lexicalScore, 0.55);
  }

  let rawScore = lexicalScore;
  let retrievalMethod: DomainScore["retrievalMethod"] = "lexical";

  if (
    playbook.domain !== "general_software" &&
    !explicitRejection &&
    negativeHits === 0 &&
    semanticProfile.totalQueryEnergy > 0
  ) {
    const metrics = semanticProfile.byDomain.get(playbook.domain);
    if (metrics && metrics.distinctClusters >= 2) {
      const cosine = Math.min(
        1,
        metrics.dotProduct /
          (Math.sqrt(semanticProfile.totalQueryEnergy) * SEMANTIC_PROTOTYPE_NORM),
      );
      const semanticRaw =
        Math.min(
          0.95,
          cosine * 0.65 + Math.min(0.35, metrics.distinctClusters * 0.15),
        ) -
        negatedSignals.length * 0.15;
      if (semanticRaw > lexicalScore) {
        rawScore = semanticRaw;
        retrievalMethod = "hybrid_semantic";
      }
    }
  }

  const confidence = Math.round(Math.max(0, Math.min(1, rawScore)) * 100) / 100;

  return {
    domain: playbook.domain,
    confidence,
    matchedSignals,
    negatedSignals,
    retrievalMethod,
  };
}

/**
 * Stage 3B: Confidence-Gated, Negation-Safe 2-Tier Playbook Retrieval.
 *
 * - Always returns the 5 Tier 1 Universal Pillars.
 * - Combines non-overlapping lexical matching with local concept-vector semantic
 *   prototype cosine similarity (`hybrid_semantic`) under <15ms latency.
 * - Activates Tier 2 domain probes ONLY when a specialized playbook reaches
 *   confidence >= 0.75 (without negation); otherwise selects `general_software`
 *   with zero extra noise.
 */
export function retrievePlaybook(text: string): PlaybookRetrievalResult {
  const startedAt = performance.now();
  const normalized = text.trim();
  const semanticProfile = computeSemanticDomainMetrics(normalized);

  const candidateScores: DomainScore[] = DOMAIN_PLAYBOOKS.filter(
    (playbook) => playbook.domain !== "general_software",
  )
    .map((playbook) => scorePlaybook(normalized, playbook, semanticProfile))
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
