import {
  compileWorkspace,
  isProbeAddressed,
} from "@/lib/verifier/compileWorkspace";
import { verifyAuditOutput } from "@/lib/verifier/quoteVerifier";
import type {
  BucketKey,
  CompiledWorkspace,
  LlmDraftQuestion,
  LlmExtractedItem,
  LlmMissingFlag,
  NormalizedInput,
  PlaybookRetrievalResult,
  PreScanResult,
  RawAuditOutput,
  VerifiedAuditResult,
  VerifiedItem,
} from "@/types/briefready";

export interface DeterministicAuditBundle {
  rawOutput: RawAuditOutput;
  verification: VerifiedAuditResult;
  workspace: CompiledWorkspace;
}

function anchorBucketHasSmell(preScan: PreScanResult, bucket: BucketKey): boolean {
  return preScan.smells.some((smell) => smell.bucketHint === bucket);
}

/**
 * Builds a deterministic, quote-grounded `RawAuditOutput` exclusively from
 * Stage 2 Pre-Scan signals/smells and Stage 3 Playbook pillars/probes.
 * Used for both Zero-Crash API Fallback Mode and Offline Local-Only Rule Mode.
 */
export function buildFallbackRawAudit(
  preScan: PreScanResult,
  playbook: PlaybookRetrievalResult,
  submittedText?: string,
): RawAuditOutput {
  const items: LlmExtractedItem[] = [];
  const missing: LlmMissingFlag[] = [];
  const questions: LlmDraftQuestion[] = [];
  const pseudoConfirmedItems: VerifiedItem[] = [];

  for (const anchor of preScan.anchors) {
    const isDeliverable =
      anchor.bucketHint === "deliverables_pages" ||
      anchor.bucketHint === "features";
    items.push({
      id: `fb_${anchor.id}`,
      bucket: anchor.bucketHint,
      status: "confirmed",
      summary: anchor.label,
      source_quote: anchor.quote,
      is_deliverable: isDeliverable,
    });
    pseudoConfirmedItems.push({
      id: `fb_${anchor.id}`,
      bucket: anchor.bucketHint,
      status: "confirmed",
      summary: anchor.label,
      source_quote: anchor.quote,
      verifiedQuote: anchor.quote,
      span: anchor.span,
      verificationStatus: "verified_exact",
      origin: "prescan_anchor",
      is_deliverable: isDeliverable,
    });
  }

  for (const smell of preScan.smells) {
    const itemId = `fb_${smell.id}`;
    items.push({
      id: itemId,
      bucket: smell.bucketHint,
      status: "unclear",
      summary: `Clarify "${smell.quote}"`,
      source_quote: smell.quote,
      risk_reason: smell.reason,
      is_deliverable: false,
    });
  }

  const confirmedBuckets = new Set<BucketKey>(
    preScan.anchors.map((anchor) => anchor.bucketHint),
  );
  const coveredBucketsByProbes = new Set<BucketKey>();

  if (playbook.tier2Activated) {
    for (const probe of playbook.domainProbes) {
      if (isProbeAddressed(probe, pseudoConfirmedItems, submittedText)) {
        continue;
      }

      const missingId = `fb_missing_${probe.id}`;
      coveredBucketsByProbes.add(probe.bucket);
      missing.push({
        id: missingId,
        bucket: probe.bucket,
        pillar_or_probe_id: probe.id,
        label: probe.label,
        reason: `Domain playbook (${playbook.selectedDomain}) requires confirmation for ${probe.label.toLowerCase()}.`,
        priority: probe.priority,
        question: probe.question,
      });

      questions.push({
        id: `fb_q_${probe.id}`,
        bucket: probe.bucket,
        priority: probe.priority,
        question: probe.question,
        linked_item_ids: [missingId],
      });
    }
  }

  for (const pillar of playbook.universalPillars) {
    const hasConfirmedWithoutSmell =
      confirmedBuckets.has(pillar.key) &&
      !anchorBucketHasSmell(preScan, pillar.key);
    if (hasConfirmedWithoutSmell || coveredBucketsByProbes.has(pillar.key)) {
      continue;
    }

    const missingId = `fb_missing_${pillar.id}`;
    missing.push({
      id: missingId,
      bucket: pillar.key,
      pillar_or_probe_id: pillar.id,
      label: pillar.label,
      reason: `No confirmed ${pillar.label.toLowerCase()} details found in client request.`,
      priority: pillar.priority,
      question: pillar.defaultQuestion,
    });

    questions.push({
      id: `fb_q_${pillar.id}`,
      bucket: pillar.key,
      priority: pillar.priority,
      question: pillar.defaultQuestion,
      linked_item_ids: [missingId],
    });
  }

  const missingBuckets = new Set<BucketKey>(missing.map((flag) => flag.bucket));
  for (const smell of preScan.smells) {
    if (missingBuckets.has(smell.bucketHint)) {
      continue;
    }
    questions.push({
      id: `fb_q_${smell.id}`,
      bucket: smell.bucketHint,
      priority: smell.bucketHint === "definition_of_done" ? "P1" : "P0",
      question: smell.suggestedQuestion,
      linked_item_ids: [`fb_${smell.id}`],
    });
  }

  return {
    items,
    contradictions: [],
    missing,
    questions,
  };
}

/**
 * Executes the full deterministic fallback / offline rule pipeline
 * through Stage 5 Quote Verification and Stage 6 Workspace Compilation.
 */
export function runDeterministicAudit(
  normalizedInput: NormalizedInput,
  preScan: PreScanResult,
  playbook: PlaybookRetrievalResult,
): DeterministicAuditBundle {
  const rawOutput = buildFallbackRawAudit(
    preScan,
    playbook,
    normalizedInput.normalizedText,
  );
  const verification = verifyAuditOutput(
    normalizedInput.normalizedText,
    rawOutput,
    preScan,
  );
  const workspace = compileWorkspace(
    normalizedInput.normalizedText,
    verification,
    playbook,
  );

  return {
    rawOutput,
    verification,
    workspace,
  };
}
