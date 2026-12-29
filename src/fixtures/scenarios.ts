import type { PlaybookDomain } from "@/types/briefready";

export interface ValidationScenario {
  id: string;
  title: string;
  badge: string;
  channel: "WhatsApp" | "Slack" | "Email" | "Quick Prompt";
  description: string;
  expectedDomain: PlaybookDomain;
  rawText: string;
  followUpReply?: string;
}

export const VALIDATION_SCENARIOS: readonly ValidationScenario[] = [
  {
    id: "scenario_canonical_benchmark",
    title: "1. Canonical Benchmark",
    badge: "Vague 1-Liner",
    channel: "Quick Prompt",
    description:
      "The canonical 5-word benchmark exposing zero confirmed deliverables, 2 IEEE-29148 ambiguity traps, and 4 P0 Universal Pillar blockers.",
    expectedDomain: "general_software",
    rawText: "Build a modern website quickly.",
    followUpReply:
      "Build a modern website quickly.\n\nClient reply: Need 5 pages (Home, About, Services, Pricing, Contact) with 1 contact form, budget $1,500, launch by March 15, 2026. Copy and photos provided by us.",
  },
  {
    id: "scenario_ecommerce_whatsapp",
    title: "2. Messy E-Commerce Chat",
    badge: "WhatsApp · E-Commerce",
    channel: "WhatsApp",
    description:
      "Informal store brief with concrete product count and budget mixed with UPI complexity, ASAP timeline, subjective styling, and PII.",
    expectedDomain: "web_ecommerce",
    rawText: [
      "Hi! Need an online store for BloomBakes asap!!",
      "Around 40 products initially, must have UPI payment, premium look, maybe shipping and tax rules later.",
      "Budget Rs. 25,000. Share details on orders@bloombakes.in or +91 98765 43210, current page https://bloombakes.in",
    ].join("\n"),
    followUpReply: [
      "Hi! Need an online store for BloomBakes asap!!",
      "Around 40 products initially, must have UPI payment, premium look, maybe shipping and tax rules later.",
      "Budget Rs. 25,000. Share details on orders@bloombakes.in or +91 98765 43210, current page https://bloombakes.in",
      "",
      "Client reply: Launch by Jan 30, 2026. Use Razorpay for UPI, we will supply all product photos and descriptions, 2 revision rounds included.",
    ].join("\n"),
  },
  {
    id: "scenario_saas_booking",
    title: "3. SaaS Booking Portal",
    badge: "Slack · SaaS / App",
    channel: "Slack",
    description:
      "Multi-role dashboard and appointment scheduling brief with hidden auth/calendar complexity and conflicting timeline cues.",
    expectedDomain: "web_saas_app",
    rawText: [
      "Hey team, looking to build a SaaS web app for our clinic network:",
      "- Customer portal + admin dashboard with login and user roles",
      "- Appointment booking with calendar sync and notifications",
      "- A few custom reports etc.",
      "Need this live ASAP within 2 weeks, though full rollout target is Q3 2026 after 2 revision rounds.",
    ].join("\n"),
  },
  {
    id: "scenario_branding_negation",
    title: "4. Design Kit & Negation Guard",
    badge: "Email · Design & Branding",
    channel: "Email",
    description:
      "UI/UX & brand identity brief testing .ai deliverable preservation, literal noun safety ('cleaning service'), and negated e-commerce traps.",
    expectedDomain: "design_branding",
    rawText: [
      "Subject: Brand Kit & Figma UI for Sparkle Cleaning Service",
      "",
      "We run a cleaning service and are NOT building an online store (no e-commerce, without checkout).",
      "We need a logo and brand kit in Figma with 3 concepts, 2 revision rounds, and final logo.ai + SVG/PDF deliverables.",
      "Looking for a clean, user-friendly look by Feb 20, 2026 for $1,200.",
    ].join("\n"),
  },
] as const;
