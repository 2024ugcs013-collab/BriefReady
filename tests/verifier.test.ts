import { describe, expect, it } from "vitest";
import { normalizeInput } from "@/lib/normalizeInput";
import { retrievePlaybook } from "@/lib/playbooks/retriever";
import { runPreScan } from "@/lib/scanner/preScanner";
import {
  compileWorkspace,
  computeReadinessSummary,
  mergeHighlightIntervals,
} from "@/lib/verifier/compileWorkspace";
import { runDeterministicAudit } from "@/lib/verifier/fallbackAudit";
import {
  verifyAuditOutput,
  verifyQuoteAgainstText,
} from "@/lib/verifier/quoteVerifier";
import {
  BUCKET_KEYS,
  DEFAULT_UNRESOLVED_LABEL,
  MAX_PRIMARY_QUESTIONS,
  type RawAuditOutput,
} from "@/types/briefready";
import { GOLDEN_CASES } from "./goldenCases";

describe("Stage 5: Quote-Verification Guardrail", () => {
  it("distinguishes verified_exact vs verified_normalized and replaces normalized quotes verbatim", () => {
    const text = "Need:\n  - 40   products\n  - UPI\n  - İstanbul store";

    const exact = verifyQuoteAgainstText(text, "UPI");
    expect(exact.matched).toBe(true);
    expect(exact.verificationStatus).toBe("verified_exact");
    expect(exact.verifiedQuote).toBe("UPI");
    expect(text.slice(exact.span!.start, exact.span!.end)).toBe("UPI");

    const normalized = verifyQuoteAgainstText(text, "40 products");
    expect(normalized.matched).toBe(true);
    expect(normalized.verificationStatus).toBe("verified_normalized");
    expect(normalized.verifiedQuote).toBe("40   products");
    expect(text.slice(normalized.span!.start, normalized.span!.end)).toBe(
      "40   products",
    );

    const caseFolded = verifyQuoteAgainstText(text, "upi");
    expect(caseFolded.matched).toBe(true);
    expect(caseFolded.verificationStatus).toBe("verified_normalized");
    expect(caseFolded.verifiedQuote).toBe("UPI");

    const unicodeFolded = verifyQuoteAgainstText(text, "i\u0307stanbul store");
    expect(unicodeFolded.matched).toBe(true);
    expect(unicodeFolded.verifiedQuote).toBe("İstanbul store");
  });

  it("rejects empty, punctuation-only, and fabricated quotes", () => {
    const text = "Build a modern website quickly.";

    expect(verifyQuoteAgainstText(text, "").matched).toBe(false);
    expect(verifyQuoteAgainstText(text, "   ").matched).toBe(false);
    expect(verifyQuoteAgainstText(text, "...").matched).toBe(false);
    expect(verifyQuoteAgainstText(text, "5 pages").matched).toBe(false);
  });

  it("prefers boundary-aligned matches and blocks hallucinated claims & pure smells", () => {
    const text = "We want to modernize.\nBuild a modern site quickly.";
    const preScan = runPreScan(text);

    const raw: RawAuditOutput = {
      items: [
        {
          id: "i1",
          bucket: "deliverables_pages",
          status: "confirmed",
          summary: "Modern styling",
          source_quote: "modern",
          is_deliverable: true,
        },
        {
          id: "i2",
          bucket: "deliverables_pages",
          status: "confirmed",
          summary: "8 custom pages",
          source_quote: "8 custom pages",
          is_deliverable: true,
        },
        {
          id: "i3",
          bucket: "features",
          status: "unclear",
          summary: "Fabricated unclear claim",
          source_quote: "GraphQL federation",
        },
      ],
      contradictions: [
        {
          id: "c1",
          bucket: "dates_timeline",
          summary: "Fabricated timeline conflict",
          quote_a: "quickly",
          quote_b: "December 2027",
          question: "When is launch?",
        },
      ],
      missing: [],
      questions: [],
    };

    const verified = verifyAuditOutput(text, raw, preScan);

    expect(verified.confirmedItems).toHaveLength(0);
    expect(verified.unclearItems.some((u) => u.verifiedQuote === "modern")).toBe(
      true,
    );
    const modernItem = verified.unclearItems.find(
      (u) => u.verifiedQuote === "modern",
    );
    expect(modernItem?.span.start).toBe(text.indexOf("modern site"));

    expect(verified.interceptedHallucinations.map((h) => h.action)).toEqual([
      "downgraded_to_missing",
      "dropped",
      "dropped",
    ]);
    expect(verified.missingItems.some((m) => m.label === "8 custom pages")).toBe(
      true,
    );
    expect(verified.stats.blockedHallucinationsCount).toBe(3);
  });

  it("keeps features-anchor is_deliverable consistent between Stage 5 recovery and fallback mode (Bug H1)", () => {
    const text = "Need 2 contact forms and 3 payment gateways.";
    const norm = normalizeInput(text);
    const preScan = runPreScan(norm.normalizedText);
    const playbook = retrievePlaybook(norm.normalizedText);

    const recovered = verifyAuditOutput(
      norm.normalizedText,
      { items: [], contradictions: [], missing: [], questions: [] },
      preScan,
    );
    const recoveredWorkspace = compileWorkspace(
      norm.normalizedText,
      recovered,
      playbook,
    );

    const fallback = runDeterministicAudit(norm, preScan, playbook);

    expect(recovered.confirmedItems.map((i) => i.is_deliverable)).toEqual([
      true,
      true,
    ]);
    expect(
      fallback.verification.confirmedItems.map((i) => i.is_deliverable),
    ).toEqual([true, true]);
    expect(
      recoveredWorkspace.deliverablesChecklist.map((c) => c.sourceQuote),
    ).toEqual(
      fallback.workspace.deliverablesChecklist.map((c) => c.sourceQuote),
    );
    expect(
      recoveredWorkspace.deliverablesChecklist.map((c) => c.sourceQuote),
    ).toEqual(["2 contact forms", "3 payment gateways"]);
  });

  it("blocks expanded pure-smell phrases and deduplicates identical-span LLM items while preserving dismissed literal nouns (Bug H2)", () => {
    const text = "Build a modern website with 40 products and clean beauty items.";
    const norm = normalizeInput(text);
    const preScan = runPreScan(norm.normalizedText);
    const playbook = retrievePlaybook(norm.normalizedText);
    const cleanSmell = preScan.smells.find(
      (s) => s.quote.toLowerCase() === "clean",
    )!;

    const verified = verifyAuditOutput(
      norm.normalizedText,
      {
        items: [
          {
            id: "m1",
            bucket: "deliverables_pages",
            status: "confirmed",
            summary: "Modern website",
            source_quote: "modern website",
            is_deliverable: true,
          },
          {
            id: "m2",
            bucket: "deliverables_pages",
            status: "confirmed",
            summary: "Catalog A",
            source_quote: "40 products",
            is_deliverable: true,
          },
          {
            id: "m3",
            bucket: "deliverables_pages",
            status: "confirmed",
            summary: "Catalog B duplicate",
            source_quote: "40 products",
            is_deliverable: true,
          },
          {
            id: "m4",
            bucket: "deliverables_pages",
            status: "confirmed",
            summary: "Clean beauty catalog items",
            source_quote: "clean beauty items",
            is_deliverable: false,
          },
        ],
        contradictions: [],
        missing: [],
        questions: [],
        dismissed_smell_ids: [cleanSmell.id],
      },
      preScan,
    );

    expect(verified.confirmedItems.map((i) => i.verifiedQuote)).toEqual([
      "40 products",
      "clean beauty items",
    ]);
    expect(verified.unclearItems.map((i) => i.verifiedQuote)).toEqual([
      "modern website",
    ]);

    const workspace = compileWorkspace(norm.normalizedText, verified, playbook);
    expect(workspace.deliverablesChecklist.map((c) => c.sourceQuote)).toEqual([
      "40 products",
    ]);
  });
});

describe("Stage 6: Sweep-Line Interval Merger & Workspace Compiler", () => {
  it("merges overlapping, nested, duplicate, and out-of-bounds highlight intervals cleanly", () => {
    const text = "Build a modern website with 40 products ASAP";
    const spans = mergeHighlightIntervals(text, [
      { auditId: "c1", kind: "confirmed", span: { start: 0, end: 22 } },
      { auditId: "u1", kind: "unclear", span: { start: 8, end: 14 } },
      { auditId: "c2", kind: "confirmed", span: { start: 28, end: 39 } },
      { auditId: "c3", kind: "confirmed", span: { start: 28, end: 39 } },
      { auditId: "u2", kind: "unclear", span: { start: 40, end: 999 } },
    ]);

    expect(spans).toEqual([
      {
        id: "hl_1",
        start: 0,
        end: 8,
        kind: "confirmed",
        quote: "Build a ",
        linkedAuditIds: ["c1"],
      },
      {
        id: "hl_2",
        start: 8,
        end: 14,
        kind: "unclear",
        quote: "modern",
        linkedAuditIds: ["c1", "u1"],
      },
      {
        id: "hl_3",
        start: 14,
        end: 22,
        kind: "confirmed",
        quote: " website",
        linkedAuditIds: ["c1"],
      },
      {
        id: "hl_4",
        start: 28,
        end: 39,
        kind: "confirmed",
        quote: "40 products",
        linkedAuditIds: ["c2", "c3"],
      },
      {
        id: "hl_5",
        start: 40,
        end: 44,
        kind: "unclear",
        quote: "ASAP",
        linkedAuditIds: ["u2"],
      },
    ]);
  });

  it("populates all 6 brief sections, caps questions at 6, and computes readiness monotonically", () => {
    const norm = normalizeInput("Build a modern website quickly.");
    const pre = runPreScan(norm.normalizedText);
    const pb = retrievePlaybook(norm.normalizedText);
    const { workspace } = runDeterministicAudit(norm, pre, pb);

    expect(workspace.briefSections.map((s) => s.bucket)).toEqual([...BUCKET_KEYS]);
    for (const section of workspace.briefSections) {
      expect(section.slots.length).toBeGreaterThanOrEqual(1);
      for (const slot of section.slots) {
        expect(slot.value).toBe(DEFAULT_UNRESOLVED_LABEL);
        expect(slot.provenance).toBe("to_be_confirmed");
      }
    }

    expect(workspace.deliverablesChecklist).toHaveLength(0);
    expect(workspace.clientQuestions.length).toBe(5);
    expect(workspace.overflowQuestions).toHaveLength(0);
    expect(workspace.readiness.p0Blockers).toBe(4);
    expect(workspace.readiness.p1Questions).toBe(1);

    // Simulating resolving every slot & question drives Readiness Score to 100.
    const fullyResolved = computeReadinessSummary({
      auditCards: workspace.auditCards,
      briefSections: workspace.briefSections.map((s) => ({
        ...s,
        slots: s.slots.map((slot) => ({
          ...slot,
          provenance: "confirmed_edited" as const,
          value: "User specified requirement",
        })),
      })),
      clientQuestions: workspace.clientQuestions.map((q) => ({
        ...q,
        resolved: true,
      })),
      overflowQuestions: [],
    });
    expect(fullyResolved.score).toBe(100);
    expect(fullyResolved.p0Blockers).toBe(0);
  });

  it("retains a Tab 2 BriefSlot for every unresolved auditCard sharing a linkedQuestionId (Bug H3)", () => {
    const text =
      "Need an online store with 40 products, premium look, maybe extra pages later.";
    const norm = normalizeInput(text);
    const preScan = runPreScan(norm.normalizedText);
    const playbook = retrievePlaybook(norm.normalizedText);
    const { workspace } = runDeterministicAudit(norm, preScan, playbook);

    const unresolvedDeliverableCards = workspace.auditCards.filter(
      (c) => c.bucket === "deliverables_pages" && c.status !== "confirmed",
    );
    const deliverablesSection = workspace.briefSections.find(
      (s) => s.bucket === "deliverables_pages",
    )!;
    const unresolvedSlots = deliverablesSection.slots.filter(
      (s) => s.provenance === "to_be_confirmed",
    );

    expect(unresolvedDeliverableCards.length).toBeGreaterThanOrEqual(3);
    expect(new Set(unresolvedDeliverableCards.map((c) => c.linkedQuestionId)).size).toBe(1);
    expect(unresolvedSlots.map((s) => s.linkedAuditId)).toEqual(
      unresolvedDeliverableCards.map((c) => c.id),
    );
  });

  it("routes shipping/tax to constraints and merges unclear smells by topic without overwriting canonical pillar questions (Bug H4)", () => {
    const ecomText =
      "Need an online store with 40 products, UPI payment, maybe shipping and tax rules later. Budget Rs. 25,000.";
    const ecomNorm = normalizeInput(ecomText);
    const ecomPre = runPreScan(ecomNorm.normalizedText);
    const ecomPb = retrievePlaybook(ecomNorm.normalizedText);
    const ecomBundle = runDeterministicAudit(ecomNorm, ecomPre, ecomPb);

    const shippingCard = ecomBundle.workspace.auditCards.find(
      (c) => c.quote === "shipping",
    )!;
    const taxCard = ecomBundle.workspace.auditCards.find(
      (c) => c.quote === "tax",
    )!;
    const allEcomQuestions = [
      ...ecomBundle.workspace.clientQuestions,
      ...ecomBundle.workspace.overflowQuestions,
    ];
    const shippingQuestion = allEcomQuestions.find((q) =>
      q.linkedAuditIds.includes(shippingCard.id),
    )!;
    const taxQuestion = allEcomQuestions.find((q) =>
      q.linkedAuditIds.includes(taxCard.id),
    )!;

    expect(shippingCard.bucket).toBe("constraints");
    expect(taxCard.bucket).toBe("constraints");
    expect(shippingQuestion.question.toLowerCase()).toContain("shipping");
    expect(taxQuestion.question.toLowerCase()).toContain("tax");
    expect(shippingQuestion.id).toBe(taxQuestion.id);

    // SaaS: calendar sync + notifications route to saas_workflow_depth (not saas_roles_auth),
    // while unrelated unclear features like live chat are not swallowed into User Roles.
    const saasText =
      "Build a SaaS web app with dashboard, login, appointment booking, calendar sync, notifications, and live chat.";
    const saasNorm = normalizeInput(saasText);
    const saasPre = runPreScan(saasNorm.normalizedText);
    const saasPb = retrievePlaybook(saasNorm.normalizedText);
    const saasBundle = runDeterministicAudit(saasNorm, saasPre, saasPb);

    const allSaasQuestions = [
      ...saasBundle.workspace.clientQuestions,
      ...saasBundle.workspace.overflowQuestions,
    ];
    const notifCard = saasBundle.workspace.auditCards.find(
      (c) => c.quote === "notifications",
    )!;
    const liveChatCard = saasBundle.workspace.auditCards.find(
      (c) => c.quote === "live chat",
    )!;
    const notifQuestion = allSaasQuestions.find(
      (q) => q.id === notifCard.linkedQuestionId,
    )!;
    const liveChatQuestion = allSaasQuestions.find(
      (q) => q.id === liveChatCard.linkedQuestionId,
    )!;

    expect(notifQuestion.question.toLowerCase()).toContain("core workflow");
    expect(liveChatQuestion.question.toLowerCase()).toContain("live chat");

    // Curated Universal Pillar question is not overwritten by a narrow llm_draft.
    const overwriteText = "Build a modern website quickly.";
    const overwritePre = runPreScan(overwriteText);
    const overwritePb = retrievePlaybook(overwriteText);
    const overwriteVerified = verifyAuditOutput(
      overwriteText,
      {
        items: [],
        contradictions: [],
        missing: [],
        questions: [
          {
            id: "q_narrow",
            bucket: "deliverables_pages",
            priority: "P0",
            question: "Which pages, screens, or deliverables are in scope for launch?",
            linked_item_ids: [`verified_${overwritePre.smells[0]!.id}`],
          },
        ],
      },
      overwritePre,
    );
    const overwriteWs = compileWorkspace(
      overwriteText,
      overwriteVerified,
      overwritePb,
    );
    const deliverablesQuestion = overwriteWs.clientQuestions.find(
      (q) => q.bucket === "deliverables_pages",
    )!;
    expect(deliverablesQuestion.question).toBe(
      overwritePb.universalPillars[0]!.defaultQuestion,
    );
  });
});

describe("Golden Suite (15 Cases): 100% Quote Grounding, 0% Leakage, & Zero-Crash Fallback", () => {
  it("achieves 100% quote grounding and 0% unverified checklist leakage across all 15 golden cases", () => {
    expect(GOLDEN_CASES).toHaveLength(15);

    for (const gc of GOLDEN_CASES) {
      const norm = normalizeInput(gc.rawText);
      const preScan = runPreScan(norm.normalizedText);
      const playbook = retrievePlaybook(norm.normalizedText);

      // 1. Domain playbook & pre-scan checks
      expect(playbook.selectedDomain, gc.id).toBe(gc.expectedDomain);
      expect(playbook.tier2Activated, gc.id).toBe(gc.expectedTier2Activated);

      const anchorQuotes = preScan.anchors.map((a) => a.quote);
      for (const expectedAnchor of gc.expectedAnchorQuotes) {
        expect(anchorQuotes, `${gc.id} anchor ${expectedAnchor}`).toContain(
          expectedAnchor,
        );
      }

      const smellQuotesLower = preScan.smells.map((s) => s.quote.toLowerCase());
      for (const expectedSmell of gc.expectedSmellQuotes) {
        expect(smellQuotesLower, `${gc.id} smell ${expectedSmell}`).toContain(
          expectedSmell.toLowerCase(),
        );
      }

      // 2. Hostile LLM simulation through Stage 5 + Stage 6
      const verified = verifyAuditOutput(
        norm.normalizedText,
        gc.hostileMockLlmOutput,
        preScan,
      );
      const workspace = compileWorkspace(norm.normalizedText, verified, playbook);

      // Every confirmed & unclear item must match verbatim in normalizedText.
      for (const item of [...verified.confirmedItems, ...verified.unclearItems]) {
        expect(
          norm.normalizedText.slice(item.span.start, item.span.end),
        ).toBe(item.verifiedQuote);
      }

      // Zero fabricated terms may enter confirmedItems, deliverablesChecklist, or clientQuestions.
      const confirmedSerialized = verified.confirmedItems
        .map((c) => `${c.summary} ${c.verifiedQuote}`.toLowerCase())
        .join(" ");
      const checklistSerialized = workspace.deliverablesChecklist
        .map((c) => `${c.text} ${c.sourceQuote ?? ""}`.toLowerCase())
        .join(" ");
      const questionsSerialized = [
        ...workspace.clientQuestions,
        ...workspace.overflowQuestions,
      ]
        .map((q) => q.question.toLowerCase())
        .join(" ");

      for (const forbidden of gc.forbiddenHallucinatedTerms) {
        expect(confirmedSerialized, `${gc.id} confirmed`).not.toContain(
          forbidden.toLowerCase(),
        );
        expect(checklistSerialized, `${gc.id} checklist`).not.toContain(
          forbidden.toLowerCase(),
        );
        expect(questionsSerialized, `${gc.id} questions`).not.toContain(
          forbidden.toLowerCase(),
        );
      }

      for (const chk of workspace.deliverablesChecklist) {
        expect(chk.provenance).toBe("confirmed_quote");
        expect(chk.span).toBeDefined();
        expect(
          norm.normalizedText.slice(chk.span!.start, chk.span!.end),
        ).toBe(chk.sourceQuote);
      }

      // Non-overlapping sweep-line highlights invariant
      for (let i = 0; i < workspace.highlights.length; i += 1) {
        const hl = workspace.highlights[i]!;
        expect(norm.normalizedText.slice(hl.start, hl.end)).toBe(hl.quote);
        if (i > 0) {
          expect(workspace.highlights[i - 1]!.end).toBeLessThanOrEqual(hl.start);
        }
      }

      // Question cap invariant
      expect(workspace.clientQuestions.length).toBeLessThanOrEqual(
        MAX_PRIMARY_QUESTIONS,
      );

      // 3. Deterministic Fallback / Offline Rule Mode across all 15 golden cases
      const fallback = runDeterministicAudit(norm, preScan, playbook);
      expect(fallback.verification.interceptedHallucinations).toHaveLength(0);
      expect(fallback.workspace.briefSections).toHaveLength(6);
      expect(fallback.workspace.clientQuestions.length).toBeLessThanOrEqual(
        MAX_PRIMARY_QUESTIONS,
      );
      for (const chk of fallback.workspace.deliverablesChecklist) {
        expect(chk.provenance).toBe("confirmed_quote");
        expect(
          norm.normalizedText.slice(chk.span!.start, chk.span!.end),
        ).toBe(chk.sourceQuote);
      }
    }
  });

  it("handles empty, whitespace-only, and max-length inputs safely without crashing", () => {
    for (const edgeText of ["", "   \n\n\t  ", "word ".repeat(3000)]) {
      const norm = normalizeInput(edgeText);
      const preScan = runPreScan(norm.normalizedText);
      const playbook = retrievePlaybook(norm.normalizedText);
      const fallback = runDeterministicAudit(norm, preScan, playbook);

      expect(fallback.workspace.briefSections).toHaveLength(6);
      expect(fallback.workspace.deliverablesChecklist).toHaveLength(0);
      expect(fallback.workspace.clientQuestions.length).toBeLessThanOrEqual(
        MAX_PRIMARY_QUESTIONS,
      );
    }
  });

  it("enforces fix regressions: contradiction merge, asset ownership, platform skip, and bucket-smell symmetry", () => {
    const gc09 = GOLDEN_CASES.find((c) => c.id === "gc_09_explicit_contradiction")!;
    const n9 = normalizeInput(gc09.rawText);
    const p9 = runPreScan(n9.normalizedText);
    const pb9 = retrievePlaybook(n9.normalizedText);
    const v9 = verifyAuditOutput(n9.normalizedText, gc09.hostileMockLlmOutput, p9);
    const w9 = compileWorkspace(n9.normalizedText, v9, pb9);
    const timelineQuestions9 = w9.clientQuestions.filter(
      (q) => q.bucket === "dates_timeline",
    );
    expect(timelineQuestions9).toHaveLength(1);

    const gc11 = GOLDEN_CASES.find((c) => c.id === "gc_11_shopify_solo_ecommerce")!;
    const n11 = normalizeInput(gc11.rawText);
    const p11 = runPreScan(n11.normalizedText);
    const pb11 = retrievePlaybook(n11.normalizedText);
    const fb11 = runDeterministicAudit(n11, p11, pb11);
    const q11Text = [
      ...fb11.workspace.clientQuestions,
      ...fb11.workspace.overflowQuestions,
    ]
      .map((q) => q.question.toLowerCase())
      .join(" ");
    expect(q11Text).toContain("product photos");
    expect(q11Text).not.toContain("prefer a platform like shopify");

    const gc02 = GOLDEN_CASES.find((c) => c.id === "gc_02_messy_ecommerce_whatsapp")!;
    const n2 = normalizeInput(gc02.rawText);
    const p2 = runPreScan(n2.normalizedText);
    const pb2 = retrievePlaybook(n2.normalizedText);
    const v2 = verifyAuditOutput(n2.normalizedText, gc02.hostileMockLlmOutput, p2);
    const w2 = compileWorkspace(n2.normalizedText, v2, pb2);
    expect(
      w2.auditCards.some(
        (c) => c.status === "missing" && c.bucket === "deliverables_pages",
      ),
    ).toBe(true);
  });

  it("enforces Bug 5-6 and Gap 9 regressions: curly quotes, orphan draft questions, Tab 2 zero leakage, and smell dismissal", () => {
    // Bug 5: Curly apostrophes normalize cleanly while slicing verbatim.
    const smartText = "Client\u2019s copy and \u201c40 products\u201d";
    const smartMatch = verifyQuoteAgainstText(smartText, 'Client\'s copy');
    expect(smartMatch.matched).toBe(true);
    expect(smartMatch.verificationStatus).toBe("verified_normalized");
    expect(smartMatch.verifiedQuote).toBe("Client\u2019s copy");

    // Bug 6A: Orphan draft question whose linked item was blocked is dropped.
    const baseText = "Build a modern website quickly.";
    const basePre = runPreScan(baseText);
    const basePb = retrievePlaybook(baseText);
    const orphanVer = verifyAuditOutput(
      baseText,
      {
        items: [
          {
            id: "fake_m",
            bucket: "features",
            status: "confirmed",
            summary: "Shiprocket sync",
            source_quote: "Shiprocket sync",
          },
        ],
        contradictions: [],
        missing: [],
        questions: [
          {
            id: "q_fake",
            bucket: "features",
            priority: "P0",
            question: "Which Shiprocket plan do you use?",
            linked_item_ids: ["fake_m"],
          },
        ],
      },
      basePre,
    );
    const orphanWs = compileWorkspace(baseText, orphanVer, basePb);
    expect(
      [...orphanWs.clientQuestions, ...orphanWs.overflowQuestions].some((q) =>
        q.question.includes("Shiprocket"),
      ),
    ).toBe(false);

    // Bug 6B: Blocked hallucinations do not leak into Tab 2 EditableBrief slots.
    const gc03 = GOLDEN_CASES.find((c) => c.id === "gc_03_negated_shop_marketing")!;
    const n3 = normalizeInput(gc03.rawText);
    const v3 = verifyAuditOutput(
      n3.normalizedText,
      gc03.hostileMockLlmOutput,
      runPreScan(n3.normalizedText),
    );
    const w3 = compileWorkspace(
      n3.normalizedText,
      v3,
      retrievePlaybook(n3.normalizedText),
    );
    const featureSlotLabels =
      w3.briefSections
        .find((s) => s.bucket === "features")
        ?.slots.map((s) => s.label) ?? [];
    expect(featureSlotLabels).not.toContain("Stripe checkout flow");

    // Gap 9: LLM can dismiss literal-noun vague adjectives, but cannot suppress elastic deadlines.
    const literalText = "Store for clean beauty products needed ASAP.";
    const literalPre = runPreScan(literalText);
    const cleanSmell = literalPre.smells.find(
      (s) => s.quote.toLowerCase() === "clean",
    )!;
    const asapSmell = literalPre.smells.find(
      (s) => s.quote.toLowerCase() === "asap",
    )!;
    const gap9Ver = verifyAuditOutput(
      literalText,
      {
        items: [],
        contradictions: [],
        missing: [],
        questions: [],
        dismissed_smell_ids: [cleanSmell.id, asapSmell.id],
      },
      literalPre,
    );
    expect(
      gap9Ver.unclearItems.some((u) => u.verifiedQuote.toLowerCase() === "clean"),
    ).toBe(false);
    expect(
      gap9Ver.unclearItems.some((u) => u.verifiedQuote.toLowerCase() === "asap"),
    ).toBe(true);
  });

  it("deduplicates overlapping LLM draft questions against pillar defaults and same-bucket missing questions", () => {
    const text =
      "Need a tutoring platform for guitar students in Pune. Launch fast. Maybe Android app later.";
    const ws = compileWorkspace(
      text,
      {
        confirmedItems: [],
        unclearItems: [
          {
            id: "item_6",
            bucket: "dates_timeline",
            status: "unclear",
            summary: "Elastic deadline",
            source_quote: "Launch fast",
            verifiedQuote: "Launch fast",
            span: { start: 53, end: 64 },
            verificationStatus: "verified_exact",
            origin: "llm",
            is_deliverable: false,
          },
          {
            id: "item_7",
            bucket: "deliverables_pages",
            status: "unclear",
            summary: "Deferred Android app",
            source_quote: "Maybe Android app later",
            verifiedQuote: "Maybe Android app later",
            span: { start: 66, end: 89 },
            verificationStatus: "verified_exact",
            origin: "llm",
            is_deliverable: false,
          },
        ],
        contradictions: [],
        missingItems: [
          {
            id: "missing_1",
            bucket: "deliverables_pages",
            pillar_or_probe_id: "pillar_deliverables_pages",
            label: "Platform & Screens",
            reason: "Android app is tentative.",
            priority: "P0",
            question:
              "Is the initial release strictly web-based, or must an Android app be included in the initial launch scope?",
          },
        ],
        draftQuestions: [
          {
            id: "q_date",
            bucket: "dates_timeline",
            priority: "P0",
            question: "What is your exact target calendar date for 'launch fast'?",
            linked_item_ids: ["item_6"],
          },
          {
            id: "q_android",
            bucket: "deliverables_pages",
            priority: "P1",
            question:
              "Should we completely exclude the Android app from this phase, or keep it in scope?",
            linked_item_ids: ["item_7"],
          },
        ],
        interceptedHallucinations: [],
        stats: {
          totalClaimedConfirmed: 0,
          verifiedExactCount: 2,
          verifiedNormalizedCount: 0,
          blockedHallucinationsCount: 0,
        },
      },
      retrievePlaybook(text),
    );

    const allQuestions = [...ws.clientQuestions, ...ws.overflowQuestions];
    expect(allQuestions.filter((q) => q.bucket === "dates_timeline")).toHaveLength(1);
    expect(
      allQuestions.filter((q) => q.question.toLowerCase().includes("android app")),
    ).toHaveLength(1);
  });
});
