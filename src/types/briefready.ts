/**
 * Core domain types, canonical 6-bucket taxonomy, provenance contracts,
 * and stage-by-stage payloads shared across BriefReady backend & UI.
 */

export const MAX_INPUT_CHARS = 10_000;
export const PLAYBOOK_CONFIDENCE_THRESHOLD = 0.75;
export const MAX_PRIMARY_QUESTIONS = 6;
export const MIN_PRIMARY_QUESTIONS = 4;
export const DEFAULT_UNRESOLVED_LABEL = "To be confirmed" as const;

export const BUCKET_KEYS = [
  "deliverables_pages",
  "features",
  "constraints",
  "dates_timeline",
  "responsibilities_content",
  "definition_of_done",
] as const;

export type BucketKey = (typeof BUCKET_KEYS)[number];

export interface BucketMeta {
  key: BucketKey;
  label: string;
  description: string;
}

export const BUCKET_META: Record<BucketKey, BucketMeta> = {
  deliverables_pages: {
    key: "deliverables_pages",
    label: "Deliverables & Pages",
    description: "Explicit outputs, page counts, specific pages/screens, file formats.",
  },
  features: {
    key: "features",
    label: "Features & Functionality",
    description: "Explicit user actions, workflows, forms, booking, auth, payments.",
  },
  constraints: {
    key: "constraints",
    label: "Constraints & Tech Rules",
    description: "Budget, tech stack, platform, device/browser rules, explicit exclusions.",
  },
  dates_timeline: {
    key: "dates_timeline",
    label: "Dates & Timeline",
    description: "Target launch dates, milestones, explicit durations.",
  },
  responsibilities_content: {
    key: "responsibilities_content",
    label: "Content & Responsibilities",
    description: "Who provides copy, photos, logos, domain, hosting, and accounts.",
  },
  definition_of_done: {
    key: "definition_of_done",
    label: "Definition of Done",
    description: "Acceptance criteria, revision limits, testing/launch handover expectations.",
  },
};

export type ProvenanceStatus =
  | "confirmed_quote"
  | "confirmed_edited"
  | "to_be_confirmed";

export const PROVENANCE_LABELS: Record<ProvenanceStatus, string> = {
  confirmed_quote: "Confirmed (Client Quote)",
  confirmed_edited: "Confirmed (Edited by You)",
  to_be_confirmed: "To be confirmed",
};

export type VerificationStatus =
  | "verified_exact"
  | "verified_normalized"
  | "rejected";

export type PlaybookDomain =
  | "web_marketing"
  | "web_ecommerce"
  | "web_saas_app"
  | "design_branding"
  | "general_software";

export type QuestionPriority = "P0" | "P1";
export type CopyFormatMode = "whatsapp_slack" | "email" | "markdown";
export type ScopeAuditFilter = "all" | "confirmed" | "unclear" | "missing";

export interface TextSpan {
  start: number;
  end: number;
}

/* -------------------------------------------------------------------------- */
/* Stage 1: Input Normalization & Optional Client-Side Privacy Scrub          */
/* -------------------------------------------------------------------------- */

export interface NormalizedInput {
  rawText: string;
  normalizedText: string;
  originalLength: number;
  normalizedLength: number;
  wasTruncated: boolean;
}

export type PiiTokenKind = "EMAIL" | "PHONE" | "URL";

export interface PiiReplacement {
  token: string;
  kind: PiiTokenKind;
  originalValue: string;
  start: number;
  end: number;
}

export interface PrivacyScrubResult {
  scrubbedText: string;
  replacements: PiiReplacement[];
  countByKind: Record<PiiTokenKind, number>;
}

/* -------------------------------------------------------------------------- */
/* Stage 2: Signal & Smell Pre-Scan (Deterministic Regex + IEEE-29148)        */
/* -------------------------------------------------------------------------- */

export type HardFactCategory = "date" | "duration" | "budget" | "count";

export type SmellCategory =
  | "vague_adjective"
  | "elastic_deadline"
  | "open_ended_trap"
  | "hidden_complexity";

export interface HardFactAnchor {
  id: string;
  category: HardFactCategory;
  bucketHint: BucketKey;
  quote: string;
  span: TextSpan;
  label: string;
}

export interface AmbiguitySmell {
  id: string;
  category: SmellCategory;
  bucketHint: BucketKey;
  quote: string;
  span: TextSpan;
  reason: string;
  suggestedQuestion: string;
}

export interface PreScanResult {
  anchors: HardFactAnchor[];
  smells: AmbiguitySmell[];
  stats: {
    anchorCount: number;
    smellCount: number;
  };
}

/* -------------------------------------------------------------------------- */
/* Stage 3: 2-Tier Playbook Retrieval                                         */
/* -------------------------------------------------------------------------- */

export type UniversalPillarKey =
  | "deliverables_pages"
  | "features"
  | "responsibilities_content"
  | "dates_timeline"
  | "definition_of_done";

export interface UniversalPillar {
  id: string;
  key: UniversalPillarKey;
  label: string;
  priority: QuestionPriority;
  defaultQuestion: string;
}

export interface DomainProbe {
  id: string;
  domain: PlaybookDomain;
  bucket: BucketKey;
  label: string;
  priority: QuestionPriority;
  question: string;
  checkKeywords: string[];
}

export interface PlaybookDefinition {
  domain: PlaybookDomain;
  label: string;
  description: string;
  positiveSignals: string[];
  negativeSignals: string[];
  probes: DomainProbe[];
}

export interface DomainScore {
  domain: PlaybookDomain;
  confidence: number;
  matchedSignals: string[];
  negatedSignals: string[];
  retrievalMethod: "lexical" | "hybrid_semantic";
}

export interface PlaybookRetrievalResult {
  universalPillars: UniversalPillar[];
  selectedDomain: PlaybookDomain;
  domainConfidence: number;
  tier2Activated: boolean;
  domainProbes: DomainProbe[];
  candidateScores: DomainScore[];
  retrievalLatencyMs: number;
}

/* -------------------------------------------------------------------------- */
/* Stage 4 & Stage 5: Structured LLM Output + Quote-Verification Guardrail    */
/* -------------------------------------------------------------------------- */

export type LlmClaimStatus = "confirmed" | "unclear";

export interface LlmExtractedItem {
  id: string;
  bucket: BucketKey;
  status: LlmClaimStatus;
  summary: string;
  source_quote: string;
  risk_reason?: string;
  is_deliverable?: boolean;
}

export interface LlmContradiction {
  id: string;
  bucket: BucketKey;
  summary: string;
  quote_a: string;
  quote_b: string;
  question: string;
}

export interface LlmMissingFlag {
  id: string;
  bucket: BucketKey;
  pillar_or_probe_id?: string;
  label: string;
  reason: string;
  priority: QuestionPriority;
  question: string;
}

export interface LlmDraftQuestion {
  id: string;
  bucket: BucketKey;
  priority: QuestionPriority;
  question: string;
  linked_item_ids?: string[];
}

export interface RawAuditOutput {
  items: LlmExtractedItem[];
  contradictions: LlmContradiction[];
  missing: LlmMissingFlag[];
  questions: LlmDraftQuestion[];
  dismissed_smell_ids?: string[];
}

export type VerifiedItemOrigin = "llm" | "prescan_anchor" | "prescan_smell";

export interface VerifiedItem extends LlmExtractedItem {
  verificationStatus: Exclude<VerificationStatus, "rejected">;
  verifiedQuote: string;
  span: TextSpan;
  origin: VerifiedItemOrigin;
}

export interface VerifiedContradiction {
  id: string;
  bucket: BucketKey;
  summary: string;
  verifiedQuoteA: string;
  verifiedQuoteB: string;
  spanA: TextSpan;
  spanB: TextSpan;
  verificationStatus: Exclude<VerificationStatus, "rejected">;
  question: string;
}

export interface InterceptedHallucination {
  itemId: string;
  attemptedStatus: LlmClaimStatus;
  bucket: BucketKey;
  summary: string;
  attemptedQuote: string;
  action: "downgraded_to_missing" | "dropped";
  reason: string;
}

export interface VerifiedAuditResult {
  confirmedItems: VerifiedItem[];
  unclearItems: VerifiedItem[];
  contradictions: VerifiedContradiction[];
  missingItems: LlmMissingFlag[];
  draftQuestions: LlmDraftQuestion[];
  interceptedHallucinations: InterceptedHallucination[];
  stats: {
    totalClaimedConfirmed: number;
    verifiedExactCount: number;
    verifiedNormalizedCount: number;
    blockedHallucinationsCount: number;
  };
}

/* -------------------------------------------------------------------------- */
/* Stage 6: Compiled 4-Tab Workspace                                          */
/* -------------------------------------------------------------------------- */

export type HighlightKind = "confirmed" | "unclear";

export interface HighlightSpan {
  id: string;
  start: number;
  end: number;
  kind: HighlightKind;
  quote: string;
  linkedAuditIds: string[];
}

export type AuditCardStatus = "confirmed" | "unclear" | "missing";

export interface ScopeAuditCard {
  id: string;
  status: AuditCardStatus;
  provenance: ProvenanceStatus;
  bucket: BucketKey;
  title: string;
  quote?: string;
  span?: TextSpan;
  verificationStatus?: Exclude<VerificationStatus, "rejected">;
  riskReason?: string;
  linkedQuestionId?: string;
  resolvedText?: string;
  isContradiction?: boolean;
  isDeliverable?: boolean;
}

export interface BriefSlot {
  id: string;
  bucket: BucketKey;
  label: string;
  value: string;
  provenance: ProvenanceStatus;
  sourceQuote?: string;
  span?: TextSpan;
  linkedAuditId?: string;
  linkedQuestionId?: string;
  isDeliverable?: boolean;
}

export interface BriefSection {
  bucket: BucketKey;
  label: string;
  description: string;
  slots: BriefSlot[];
}

export interface ChecklistItem {
  id: string;
  bucket: BucketKey;
  text: string;
  checked: boolean;
  /** Zero-Assumption Invariant: only quote-verified or user-edited items allowed. */
  provenance: Exclude<ProvenanceStatus, "to_be_confirmed">;
  sourceQuote?: string;
  span?: TextSpan;
  linkedAuditId?: string;
}

export interface ClientQuestion {
  id: string;
  bucket: BucketKey;
  priority: QuestionPriority;
  question: string;
  rationale?: string;
  linkedAuditIds: string[];
  resolved: boolean;
  resolvedAnswer?: string;
}

export interface ReadinessSummary {
  score: number;
  p0Blockers: number;
  p1Questions: number;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  totalSlots: number;
  resolvedSlots: number;
}

export interface CompiledWorkspace {
  submittedText: string;
  highlights: HighlightSpan[];
  auditCards: ScopeAuditCard[];
  briefSections: BriefSection[];
  deliverablesChecklist: ChecklistItem[];
  clientQuestions: ClientQuestion[];
  overflowQuestions: ClientQuestion[];
  readiness: ReadinessSummary;
}

/* -------------------------------------------------------------------------- */
/* API Contracts & Execution Transparency                                     */
/* -------------------------------------------------------------------------- */

export type AuditRequestMode = "auto" | "offline_rules";
export type AuditExecutionMode = "gemini" | "fallback" | "offline_rules";

export interface AuditRequest {
  rawText: string;
  mode?: AuditRequestMode;
  privacyScrubbed?: boolean;
  previousAuditText?: string;
  previousConfirmedQuotes?: string[];
}

export interface AuditDiffSummary {
  newlyConfirmedCount: number;
  newlyConfirmedIds: string[];
  remainingBlockerCount: number;
}

export interface AuditTransparency {
  executionMode: AuditExecutionMode;
  model?: string;
  latencyMs: number;
  retriedJsonRepair: boolean;
  fallbackReason?: string;
  hallucinationsBlocked: number;
  interceptedHallucinations: InterceptedHallucination[];
  warnings: string[];
}

export interface AuditResponse {
  normalizedInput: NormalizedInput;
  preScan: PreScanResult;
  playbook: PlaybookRetrievalResult;
  verification: VerifiedAuditResult;
  workspace: CompiledWorkspace;
  transparency: AuditTransparency;
  diff?: AuditDiffSummary;
}
