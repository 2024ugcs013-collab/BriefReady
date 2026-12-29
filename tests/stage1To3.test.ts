import { describe, expect, it } from "vitest";
import { normalizeInput } from "@/lib/normalizeInput";
import { DOMAIN_PLAYBOOKS, UNIVERSAL_PILLARS } from "@/lib/playbooks/definitions";
import { retrievePlaybook } from "@/lib/playbooks/retriever";
import { restorePii, scrubPii } from "@/lib/privacy/piiScrubber";
import {
  runPreScan,
  scanAmbiguitySmells,
  scanHardFactAnchors,
} from "@/lib/scanner/preScanner";
import { MAX_INPUT_CHARS, PLAYBOOK_CONFIDENCE_THRESHOLD } from "@/types/briefready";

describe("Stage 1: normalizeInput", () => {
  it("cleans stray whitespace and invisible chars while preserving proper nouns", () => {
    const raw =
      "  Build   a\u00A0modern\u200B website\r\n\r\n\r\n  for   Acme Corp on Next.js  ";
    const result = normalizeInput(raw);

    expect(result.normalizedText).toBe(
      "Build a modern website\n\nfor Acme Corp on Next.js",
    );
    expect(result.wasTruncated).toBe(false);
    expect(result.originalLength).toBe(raw.length);
    expect(result.normalizedLength).toBe(result.normalizedText.length);
  });

  it("enforces the 10,000-character cap without splitting surrogate pairs", () => {
    const prefix = "a".repeat(MAX_INPUT_CHARS - 1);
    const withBoundaryEmoji = `${prefix}🚀extra`;
    const result = normalizeInput(withBoundaryEmoji);

    expect(result.wasTruncated).toBe(true);
    expect(result.normalizedLength).toBe(MAX_INPUT_CHARS - 1);
    expect(result.normalizedText).toBe(prefix);
  });
});

describe("Round 3 Privacy: piiScrubber", () => {
  it("masks emails, phones, and URLs with exact spans and lossless restoration", () => {
    const input =
      "Build for Acme Corp ($1,500, Rs. 25,000, 2025-2026, 2026-12-29) on Next.js — email team@acme.com, team@acme.com, call +91 98765 43210, (415) 555-0192, or 9876543210, visit https://acme.com/shop?a=1.";

    const scrubbed = scrubPii(input);

    expect(scrubbed.countByKind).toEqual({ EMAIL: 2, PHONE: 3, URL: 1 });
    expect(scrubbed.scrubbedText).toContain("Acme Corp");
    expect(scrubbed.scrubbedText).toContain("$1,500");
    expect(scrubbed.scrubbedText).toContain("Rs. 25,000");
    expect(scrubbed.scrubbedText).toContain("2025-2026");
    expect(scrubbed.scrubbedText).toContain("Next.js");
    expect(scrubbed.scrubbedText).toContain("[EMAIL_1], [EMAIL_1]");
    expect(scrubbed.scrubbedText).toContain("[PHONE_1], [PHONE_2], or [PHONE_3]");
    expect(scrubbed.scrubbedText).toContain("visit [URL_1].");

    for (const rep of scrubbed.replacements) {
      expect(input.slice(rep.start, rep.end)).toBe(rep.originalValue);
    }

    expect(restorePii(scrubbed.scrubbedText, scrubbed.replacements)).toBe(input);
  });

  it("avoids token collisions and safely handles dollar signs during restoration", () => {
    const input = "Literal [EMAIL_1] plus real sales$$@acme.com and www.acme.com/docs";
    const scrubbed = scrubPii(input);

    expect(scrubbed.scrubbedText).toContain("Literal [EMAIL_1]");
    expect(scrubbed.scrubbedText).not.toContain("sales$$@acme.com");
    expect(restorePii(scrubbed.scrubbedText, scrubbed.replacements)).toBe(input);
  });

  it("preserves .ai deliverables while masking path URLs, STD landlines, and 11-digit mobiles", () => {
    const input =
      "Send final logo.ai, brand.pdf, check acme.ai/brand, or call 080-23456789 or 09876543210.";
    const scrubbed = scrubPii(input);

    expect(scrubbed.scrubbedText).toContain("logo.ai");
    expect(scrubbed.scrubbedText).toContain("brand.pdf");
    expect(scrubbed.scrubbedText).toContain("check [URL_1]");
    expect(scrubbed.scrubbedText).toContain("call [PHONE_1] or [PHONE_2].");
    expect(scrubbed.countByKind).toEqual({ EMAIL: 0, PHONE: 2, URL: 1 });
    expect(restorePii(scrubbed.scrubbedText, scrubbed.replacements)).toBe(input);
  });

  it("preserves English dot-words and spaced currency numbers without false URL/phone scrubbing (Bug H5)", () => {
    const input =
      "Users sign.in and log.in on built.in portal; landing page.in Figma; avoid app.into or page.complain; contact.us; Budget ₹ 7000000000; visit bloombakes.in/menu and acme.co.uk.";
    const scrubbed = scrubPii(input);

    expect(scrubbed.scrubbedText).toContain("sign.in");
    expect(scrubbed.scrubbedText).toContain("log.in");
    expect(scrubbed.scrubbedText).toContain("built.in");
    expect(scrubbed.scrubbedText).toContain("page.in Figma");
    expect(scrubbed.scrubbedText).toContain("app.into");
    expect(scrubbed.scrubbedText).toContain("page.complain");
    expect(scrubbed.scrubbedText).toContain("contact.us");
    expect(scrubbed.scrubbedText).toContain("₹ 7000000000");
    expect(scrubbed.scrubbedText).toContain("[URL_1]");
    expect(scrubbed.scrubbedText).toContain("[URL_2]");
    expect(scrubbed.countByKind).toEqual({ EMAIL: 0, PHONE: 0, URL: 2 });
    expect(restorePii(scrubbed.scrubbedText, scrubbed.replacements)).toBe(input);
  });
});

describe("Stage 2: preScanner", () => {
  it("extracts concrete hard-fact anchors with verbatim spans and filters false positives", () => {
    const input =
      "Need a 5-page store with 40 products, 2 revision rounds, budget ₹25000 (or $1,000-$1,500 / Rs. 40k), launch by Jan 15, 2026 in 3 weeks. We have 10 years of experience and may add a blog.";
    const anchors = scanHardFactAnchors(input);

    expect(anchors.map((a) => a.quote)).toEqual([
      "5-page",
      "40 products",
      "2 revision rounds",
      "₹25000",
      "$1,000-$1,500",
      "Rs. 40k",
      "Jan 15, 2026",
      "3 weeks",
    ]);

    for (const anchor of anchors) {
      expect(input.slice(anchor.span.start, anchor.span.end)).toBe(anchor.quote);
    }
  });

  it("flags IEEE-29148 smells while ignoring literal nouns and negated exclusions", () => {
    const benchmark = "Build a modern website quickly.";
    const benchmarkScan = runPreScan(benchmark);
    expect(benchmarkScan.anchors).toHaveLength(0);
    expect(benchmarkScan.smells.map((s) => [s.category, s.quote])).toEqual([
      ["vague_adjective", "modern"],
      ["elastic_deadline", "quickly"],
    ]);

    const guarded =
      "Quick question: we run a cleaning service with Home, About, Contact — clean UI needed, no booking, without SEO.";
    const guardedSmells = scanAmbiguitySmells(guarded);
    expect(guardedSmells.map((s) => s.quote)).toEqual(["clean"]);

    const compoundNegations =
      "We do not need user login or SEO, booking is not needed, clean up old data, send logo.ai for our fresh fast-food restaurant with few pages, just make a modern site.";
    const compoundSmells = scanAmbiguitySmells(compoundNegations);
    expect(compoundSmells.map((s) => s.quote)).toEqual(["few", "modern"]);
  });

  it("achieves >90% recall across seeded IEEE-29148 ambiguity traps with non-overlapping spans", () => {
    const traps = [
      { text: "Build a modern website.", expected: "modern" },
      { text: "Keep the layout simple.", expected: "simple" },
      { text: "Deliver it quickly please.", expected: "quickly" },
      { text: "Need the store live ASAP.", expected: "ASAP" },
      { text: "Include a few extra pages.", expected: "a few" },
      { text: "Add gallery, testimonials, etc.", expected: "etc." },
      { text: "Users need appointment booking.", expected: "booking" },
      { text: "Also handle SEO and analytics.", expected: "SEO" },
      { text: "Accept UPI checkout.", expected: "UPI" },
      { text: "We want a premium look.", expected: "premium" },
    ];

    let detected = 0;
    for (const trap of traps) {
      const scan = runPreScan(trap.text);
      const found = scan.smells.some(
        (s) => s.quote.toLowerCase() === trap.expected.toLowerCase(),
      );
      if (found) detected += 1;

      for (const item of [...scan.anchors, ...scan.smells]) {
        expect(trap.text.slice(item.span.start, item.span.end)).toBe(item.quote);
      }
    }

    expect(detected / traps.length).toBeGreaterThan(0.9);
  });

  it("extracts hyphenated durations/singular categories while guarding negated anchors, long negation lists, suffix negations, and dry-clean (Bug M2)", () => {
    const anchorInput =
      "Deliver in a 2-week timeline or 5-day sprint with 1 category and no more than 4 pages; ignore 6 sections; no 5 pages; never 3 months; do not exceed $1,500.";
    expect(scanHardFactAnchors(anchorInput).map((a) => a.quote)).toEqual([
      "2-week",
      "5-day",
      "1 category",
      "4 pages",
      "$1,500",
    ]);

    expect(scanAmbiguitySmells("Booking and payment are not needed.")).toHaveLength(0);
    expect(
      scanAmbiguitySmells("Booking is needed but payment is not needed.").map(
        (s) => s.quote,
      ),
    ).toEqual(["Booking"]);
    expect(
      scanAmbiguitySmells(
        "We do not want user accounts, email alerts, notifications, or calendar sync.",
      ),
    ).toHaveLength(0);
    expect(
      scanAmbiguitySmells("We do NOT want any just basic login."),
    ).toHaveLength(0);
    expect(scanAmbiguitySmells("Dry-clean only service.")).toHaveLength(0);
  });
});

describe("Stage 3: 2-Tier Playbooks & Retriever", () => {
  it("keeps Tier 1 at 5 Universal Pillars and defaults short/vague prompts to general_software", () => {
    expect(UNIVERSAL_PILLARS).toHaveLength(5);
    expect(DOMAIN_PLAYBOOKS).toHaveLength(5);

    const shortResult = retrievePlaybook("Build a modern website quickly.");
    expect(shortResult.universalPillars).toHaveLength(5);
    expect(shortResult.selectedDomain).toBe("general_software");
    expect(shortResult.tier2Activated).toBe(false);
    expect(shortResult.domainProbes).toHaveLength(0);
    expect(shortResult.retrievalLatencyMs).toBeLessThan(15);

    const singleSignalResult = retrievePlaybook("Add SEO");
    expect(singleSignalResult.selectedDomain).toBe("general_software");
    expect(singleSignalResult.tier2Activated).toBe(false);
  });

  it("activates the right domain playbook at >= 0.75 and respects negations", () => {
    const ecom = retrievePlaybook(
      "Need an e-commerce store with 40 products, UPI, ASAP, premium look",
    );
    expect(ecom.selectedDomain).toBe("web_ecommerce");
    expect(ecom.domainConfidence).toBeGreaterThanOrEqual(PLAYBOOK_CONFIDENCE_THRESHOLD);
    expect(ecom.tier2Activated).toBe(true);
    expect(ecom.domainProbes.length).toBeGreaterThanOrEqual(3);

    const negatedEcom = retrievePlaybook(
      "We are not building an e-commerce shop, no checkout, just a company website with a contact form and CMS",
    );
    expect(negatedEcom.selectedDomain).toBe("web_marketing");
    expect(negatedEcom.tier2Activated).toBe(true);

    const saas = retrievePlaybook(
      "Build a SaaS dashboard with login, user roles, and booking calendar sync",
    );
    expect(saas.selectedDomain).toBe("web_saas_app");
    expect(saas.tier2Activated).toBe(true);

    const branding = retrievePlaybook(
      "Need a Figma UI mockup and logo brand kit with SVG source files",
    );
    expect(branding.selectedDomain).toBe("design_branding");
    expect(branding.tier2Activated).toBe(true);

    const onlineBakery = retrievePlaybook(
      "Build an online bakery shop with 40 products, UPI, ASAP, premium look",
    );
    expect(onlineBakery.selectedDomain).toBe("web_ecommerce");
    expect(onlineBakery.tier2Activated).toBe(true);

    const shopifySolo = retrievePlaybook("Need a Shopify site for my clothing brand");
    expect(shopifySolo.selectedDomain).toBe("web_ecommerce");
    expect(shopifySolo.tier2Activated).toBe(true);

    const coffeeShopMarketing = retrievePlaybook(
      "Coffee shop company website with Home, About, Contact and contact form",
    );
    expect(coffeeShopMarketing.selectedDomain).toBe("web_marketing");
    expect(coffeeShopMarketing.tier2Activated).toBe(true);

    const smartQuoteNegation =
      "We don\u2019t need booking or e-commerce, it\u2019s just a company website with contact form.";
    expect(scanAmbiguitySmells(smartQuoteNegation)).toHaveLength(0);
    const smartPb = retrievePlaybook(smartQuoteNegation);
    expect(smartPb.selectedDomain).toBe("web_marketing");
    expect(smartPb.tier2Activated).toBe(true);
  });

  it("prevents overlapping substring double-counting and activates hybrid_semantic concept retrieval on paraphrases (Gap M1)", () => {
    const soloClientPortal = retrievePlaybook("Need a client portal");
    expect(soloClientPortal.selectedDomain).toBe("general_software");
    expect(soloClientPortal.tier2Activated).toBe(false);
    expect(soloClientPortal.domainConfidence).toBeLessThan(
      PLAYBOOK_CONFIDENCE_THRESHOLD,
    );

    const ecomParaphrase = retrievePlaybook(
      "Build an online boutique with Stripe subscriptions",
    );
    expect(ecomParaphrase.selectedDomain).toBe("web_ecommerce");
    expect(ecomParaphrase.tier2Activated).toBe(true);
    expect(ecomParaphrase.candidateScores[0]?.retrievalMethod).toBe(
      "hybrid_semantic",
    );
    expect(ecomParaphrase.retrievalLatencyMs).toBeLessThan(15);

    const saasParaphrase = retrievePlaybook(
      "Appointment planner for our clinic with clinician accounts and patient records",
    );
    expect(saasParaphrase.selectedDomain).toBe("web_saas_app");
    expect(saasParaphrase.tier2Activated).toBe(true);
    expect(saasParaphrase.candidateScores[0]?.retrievalMethod).toBe(
      "hybrid_semantic",
    );

    const negatedBoutique = retrievePlaybook(
      "No online boutique or Stripe checkout — just a brochure webpage with inquiry form and client reviews",
    );
    expect(negatedBoutique.selectedDomain).toBe("web_marketing");
    expect(negatedBoutique.tier2Activated).toBe(true);
  });
});
