import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/audit/route";
import mockAuditFixture from "@/fixtures/mockAudit.json";
import { VALIDATION_SCENARIOS } from "@/fixtures/scenarios";
import { computeAuditDiff, executeAuditPipeline } from "@/lib/auditPipeline";
import { normalizeInput } from "@/lib/normalizeInput";
import { retrievePlaybook } from "@/lib/playbooks/retriever";
import { runPreScan } from "@/lib/scanner/preScanner";
import {
  restoreAuditResponsePii,
  restoreWorkspacePii,
  scrubPii,
} from "@/lib/privacy/piiScrubber";
import { compileWorkspace } from "@/lib/verifier/compileWorkspace";
import {
  MAX_INPUT_CHARS,
  MAX_PRIMARY_QUESTIONS,
  type AuditResponse,
} from "@/types/briefready";

describe("POST /api/audit Route Handler", () => {
  it("returns 400 with no-store headers on malformed JSON, invalid payload, and blank input", async () => {
    const badJsonRes = await POST(
      new Request("http://localhost/api/audit", {
        method: "POST",
        body: "{not-json",
      }),
    );
    expect(badJsonRes.status).toBe(400);
    expect(badJsonRes.headers.get("cache-control")).toContain("no-store");

    const badShapeRes = await POST(
      new Request("http://localhost/api/audit", {
        method: "POST",
        body: JSON.stringify({ wrongField: 123 }),
      }),
    );
    expect(badShapeRes.status).toBe(400);

    const blankRes = await POST(
      new Request("http://localhost/api/audit", {
        method: "POST",
        body: JSON.stringify({ rawText: "   \n\t  " }),
      }),
    );
    expect(blankRes.status).toBe(400);
    expect(blankRes.headers.get("cache-control")).toContain("no-store");

    const oversizedRes = await POST(
      new Request("http://localhost/api/audit", {
        method: "POST",
        body: JSON.stringify({ rawText: "x".repeat(270_000) }),
      }),
    );
    expect(oversizedRes.status).toBe(413);
    expect(oversizedRes.headers.get("cache-control")).toContain("no-store");
  });

  it("handles offline_rules mode cleanly with stateless no-store headers", async () => {
    const res = await POST(
      new Request("http://localhost/api/audit", {
        method: "POST",
        body: JSON.stringify({
          rawText: "Build a modern website quickly.",
          mode: "offline_rules",
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");

    const body = (await res.json()) as AuditResponse;
    expect(body.transparency.executionMode).toBe("offline_rules");
    expect(body.workspace.briefSections).toHaveLength(6);
    expect(body.workspace.deliverablesChecklist).toHaveLength(0);
    expect(body.workspace.clientQuestions).toHaveLength(5);
  });
});

describe("executeAuditPipeline Orchestration, Fallback, Diff & Privacy Restoration", () => {
  it("runs mocked Gemini extraction, blocks ungrounded claims, and propagates retry telemetry", async () => {
    let calls = 0;
    const response = await executeAuditPipeline(
      {
        rawText: "Need an online store with 40 products and UPI.",
      },
      {
        model: "gemini-2.5-flash",
        geminiClient: {
          async generateContent() {
            calls += 1;
            if (calls === 1) {
              return { text: "{invalid-json" };
            }
            return {
              text: JSON.stringify({
                items: [
                  {
                    id: "g1",
                    bucket: "deliverables_pages",
                    status: "confirmed",
                    summary: "40 products catalog",
                    source_quote: "40 products",
                    is_deliverable: true,
                  },
                  {
                    id: "g2",
                    bucket: "features",
                    status: "confirmed",
                    summary: "Stripe auto-refund",
                    source_quote: "Stripe auto-refund",
                    is_deliverable: true,
                  },
                ],
                contradictions: [],
                missing: [],
                questions: [],
              }),
            };
          },
        },
      },
    );

    expect(response.transparency.executionMode).toBe("gemini");
    expect(response.transparency.retriedJsonRepair).toBe(true);
    expect(response.transparency.hallucinationsBlocked).toBe(1);
    expect(response.workspace.deliverablesChecklist.map((c) => c.text)).toEqual([
      "40 products catalog",
    ]);
  });

  it("degrades seamlessly to deterministic fallback on timeout or missing key and flags truncation", async () => {
    const longInput = `${"Need 5 pages by Jan 15, 2026. ".repeat(400)}extra`;
    const timeoutRes = await executeAuditPipeline(
      { rawText: longInput },
      {
        timeoutMs: 15,
        geminiClient: {
          generateContent: () => new Promise(() => {}),
        },
      },
    );

    expect(timeoutRes.normalizedInput.wasTruncated).toBe(true);
    expect(timeoutRes.normalizedInput.normalizedLength).toBeLessThanOrEqual(
      MAX_INPUT_CHARS,
    );
    expect(timeoutRes.transparency.executionMode).toBe("fallback");
    expect(timeoutRes.transparency.fallbackReason).toMatch(/timed out/i);
    expect(
      timeoutRes.transparency.warnings.some((w) => w.includes("10,000")),
    ).toBe(true);

    const noKeyRes = await executeAuditPipeline(
      { rawText: "Build a modern website quickly." },
      { apiKey: "" },
    );
    expect(noKeyRes.transparency.executionMode).toBe("fallback");
    expect(noKeyRes.workspace.clientQuestions).toHaveLength(5);
  });

  it("computes Round 3 Re-Audit Diff when previousAuditText is provided", async () => {
    const s1 = VALIDATION_SCENARIOS[0]!;
    const res = await executeAuditPipeline({
      rawText: s1.followUpReply!,
      previousAuditText: s1.rawText,
      mode: "offline_rules",
    });

    expect(res.diff).toBeDefined();
    expect(res.diff!.newlyConfirmedCount).toBeGreaterThanOrEqual(3);
    expect(res.diff!.newlyConfirmedIds).toHaveLength(
      res.diff!.newlyConfirmedCount,
    );
  });

  it("restores scrubbed PII across compiled workspace while keeping all span offsets exact", async () => {
    const ecomScenario = VALIDATION_SCENARIOS[1]!;
    const norm = normalizeInput(ecomScenario.rawText);
    const scrubbed = scrubPii(norm.normalizedText);

    expect(scrubbed.countByKind.EMAIL).toBe(1);
    expect(scrubbed.countByKind.PHONE).toBe(1);
    expect(scrubbed.countByKind.URL).toBe(1);

    const res = await executeAuditPipeline({
      rawText: scrubbed.scrubbedText,
      mode: "offline_rules",
      privacyScrubbed: true,
    });

    const restored = restoreWorkspacePii(res.workspace, scrubbed.replacements);
    expect(restored.submittedText).toBe(norm.normalizedText);

    for (const hl of restored.highlights) {
      expect(restored.submittedText.slice(hl.start, hl.end)).toBe(hl.quote);
    }
    for (const card of restored.auditCards) {
      if (card.span) {
        expect(restored.submittedText.slice(card.span.start, card.span.end)).toBe(
          card.quote,
        );
      }
    }
    for (const chk of restored.deliverablesChecklist) {
      expect(restored.submittedText.slice(chk.span!.start, chk.span!.end)).toBe(
        chk.sourceQuote,
      );
    }

    // Bug H5: Collapsing sub-token spans do not retain stale pre-restoration offsets,
    // and restoreAuditResponsePii restores normalizedInput, verification, and transparency.
    const subTokenWorkspace = {
      ...res.workspace,
      auditCards: [
        {
          id: "sub_card",
          status: "confirmed" as const,
          provenance: "confirmed_quote" as const,
          bucket: "constraints" as const,
          title: "Email contact",
          quote: "EMAIL_1",
          span: {
            start: scrubbed.scrubbedText.indexOf("[EMAIL_1]") + 1,
            end: scrubbed.scrubbedText.indexOf("[EMAIL_1]") + 8,
          },
          isDeliverable: false,
        },
      ],
    };
    const cleanedSubToken = restoreWorkspacePii(
      subTokenWorkspace,
      scrubbed.replacements,
    );
    expect(cleanedSubToken.auditCards[0]?.span).toBeUndefined();

    const fullRestored = restoreAuditResponsePii(res, scrubbed.replacements);
    expect(fullRestored.normalizedInput.normalizedText).toBe(norm.normalizedText);
    for (const anchor of fullRestored.preScan.anchors) {
      expect(
        fullRestored.workspace.submittedText.slice(
          anchor.span.start,
          anchor.span.end,
        ),
      ).toBe(anchor.quote);
    }
    for (const item of [
      ...fullRestored.verification.confirmedItems,
      ...fullRestored.verification.unclearItems,
    ]) {
      expect(
        fullRestored.workspace.submittedText.slice(item.span.start, item.span.end),
      ).toBe(item.verifiedQuote);
    }

    // Bug H5: Re-audit diff stays aligned when privacyScrubbed is true even if previousAuditText was raw.
    const prevRaw = "Need online store; contact orders@bloombakes.in asap";
    const currScrubbed = scrubPii(
      "Need online store; contact orders@bloombakes.in asap. Launch Feb 20, 2026.",
    ).scrubbedText;
    const diffRes = await executeAuditPipeline({
      rawText: currScrubbed,
      previousAuditText: prevRaw,
      privacyScrubbed: true,
      mode: "offline_rules",
    });
    expect(diffRes.diff?.newlyConfirmedCount).toBe(1);
  });

  it("avoids substring collisions and double-counting unchanged prior Gemini quotes in computeAuditDiff (Bug M3)", async () => {
    const prev = "Need a Shopify online store with Razorpay";
    const curr = "Need a Shopify online store with Razorpay. Launch Jan 30, 2026";
    const currWs = compileWorkspace(
      curr,
      {
        confirmedItems: [
          {
            id: "c1",
            bucket: "constraints",
            status: "confirmed",
            summary: "Shopify",
            source_quote: "Shopify",
            verifiedQuote: "Shopify",
            span: { start: 7, end: 14 },
            verificationStatus: "verified_exact",
            origin: "llm",
            is_deliverable: false,
          },
          {
            id: "c2",
            bucket: "features",
            status: "confirmed",
            summary: "Razorpay",
            source_quote: "Razorpay",
            verifiedQuote: "Razorpay",
            span: { start: 33, end: 41 },
            verificationStatus: "verified_exact",
            origin: "llm",
            is_deliverable: true,
          },
          {
            id: "c3",
            bucket: "dates_timeline",
            status: "confirmed",
            summary: "Jan 30, 2026",
            source_quote: "Jan 30, 2026",
            verifiedQuote: "Jan 30, 2026",
            span: { start: 50, end: 62 },
            verificationStatus: "verified_exact",
            origin: "llm",
            is_deliverable: false,
          },
        ],
        unclearItems: [],
        contradictions: [],
        missingItems: [],
        draftQuestions: [],
        interceptedHallucinations: [],
        stats: {
          totalClaimedConfirmed: 3,
          verifiedExactCount: 3,
          verifiedNormalizedCount: 0,
          blockedHallucinationsCount: 0,
        },
      },
      retrievePlaybook(curr),
    );

    // 2-arg fallback keeps unchanged Razorpay out of newlyConfirmedIds
    const fallbackDiff = computeAuditDiff(prev, currWs)!;
    expect(fallbackDiff.newlyConfirmedCount).toBe(1);
    expect(fallbackDiff.newlyConfirmedIds).toEqual(["audit_confirmed_3"]);

    // Explicit previousConfirmedQuotes lets Gemini clarify a previously unclear phrase accurately
    const exactDiff = computeAuditDiff(prev, currWs, ["Shopify"])!;
    expect(exactDiff.newlyConfirmedCount).toBe(2);

    // Boundary check: "form" in reply must NOT falsely match inside "platform" in previous text
    const replyText = "Need a platform";
    const followUp = "Confirmed: contact form";
    const boundaryWs = compileWorkspace(
      followUp,
      {
        confirmedItems: [
          {
            id: "f1",
            bucket: "features",
            status: "confirmed",
            summary: "Contact form",
            source_quote: "form",
            verifiedQuote: "form",
            span: { start: 19, end: 23 },
            verificationStatus: "verified_exact",
            origin: "llm",
            is_deliverable: true,
          },
        ],
        unclearItems: [],
        contradictions: [],
        missingItems: [],
        draftQuestions: [],
        interceptedHallucinations: [],
        stats: {
          totalClaimedConfirmed: 1,
          verifiedExactCount: 1,
          verifiedNormalizedCount: 0,
          blockedHallucinationsCount: 0,
        },
      },
      retrievePlaybook(followUp),
    );
    expect(computeAuditDiff(replyText, boundaryWs)?.newlyConfirmedCount).toBe(1);

    // POST /api/audit accepts optional previousConfirmedQuotes cleanly
    const routeDiffRes = await POST(
      new Request("http://localhost/api/audit", {
        method: "POST",
        body: JSON.stringify({
          rawText: "Need 5 pages by March 15, 2026.",
          mode: "offline_rules",
          previousAuditText: "Need 5 pages.",
          previousConfirmedQuotes: ["5 pages"],
        }),
      }),
    );
    expect(routeDiffRes.status).toBe(200);
    const routeBody = (await routeDiffRes.json()) as AuditResponse;
    expect(routeBody.diff?.newlyConfirmedCount).toBe(1);
    expect(runPreScan("Need 5 pages by March 15, 2026.").anchors).toHaveLength(2);
  });
});

describe("Validation Scenarios & mockAudit.json Fixture", () => {
  it("validates all 4 built-in scenarios and mockAudit.json fixture invariants", () => {
    expect(VALIDATION_SCENARIOS).toHaveLength(4);
    for (const sc of VALIDATION_SCENARIOS) {
      expect(retrievePlaybook(sc.rawText).selectedDomain).toBe(sc.expectedDomain);
    }

    const fixture = mockAuditFixture as AuditResponse;
    expect(fixture.workspace.briefSections).toHaveLength(6);
    expect(fixture.workspace.clientQuestions.length).toBeLessThanOrEqual(
      MAX_PRIMARY_QUESTIONS,
    );
    expect(fixture.transparency.hallucinationsBlocked).toBeGreaterThanOrEqual(1);

    for (let i = 0; i < fixture.workspace.highlights.length; i += 1) {
      const hl = fixture.workspace.highlights[i]!;
      expect(fixture.workspace.submittedText.slice(hl.start, hl.end)).toBe(
        hl.quote,
      );
      if (i > 0) {
        expect(fixture.workspace.highlights[i - 1]!.end).toBeLessThanOrEqual(
          hl.start,
        );
      }
    }
  });
});
