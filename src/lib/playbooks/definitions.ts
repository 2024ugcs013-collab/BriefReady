import type {
  PlaybookDefinition,
  PlaybookDomain,
  UniversalPillar,
} from "@/types/briefready";

/**
 * Tier 1 (Always On): 5 Universal Pillars evaluated for every project request
 * regardless of domain confidence.
 */
export const UNIVERSAL_PILLARS: readonly UniversalPillar[] = [
  {
    id: "pillar_deliverables_pages",
    key: "deliverables_pages",
    label: "Deliverables & Pages",
    priority: "P0",
    defaultQuestion:
      "Which exact pages, screens, or deliverables (and file formats, if any) are included in scope?",
  },
  {
    id: "pillar_features",
    key: "features",
    label: "Features & User Actions",
    priority: "P0",
    defaultQuestion:
      "What specific user actions or interactive features (e.g., forms, auth, payments, booking) must work at launch?",
  },
  {
    id: "pillar_responsibilities_content",
    key: "responsibilities_content",
    label: "Content & Asset Ownership",
    priority: "P0",
    defaultQuestion:
      "Who is providing the copy, images, logos, domain, and hosting accounts?",
  },
  {
    id: "pillar_dates_timeline",
    key: "dates_timeline",
    label: "Target Deadline & Milestones",
    priority: "P0",
    defaultQuestion:
      "What is the exact target launch date or fixed timeline (in days or weeks)?",
  },
  {
    id: "pillar_definition_of_done",
    key: "definition_of_done",
    label: "Definition of Done & Revisions",
    priority: "P1",
    defaultQuestion:
      "What acceptance criteria, testing sign-off, and revision round limit define completion?",
  },
] as const;

/**
 * Tier 2 (Confidence-Gated Domain Playbooks):
 * Curated local playbooks retrieved when domain confidence >= 0.75 (negation-safe).
 * `general_software` serves as the safe default with zero extra noise.
 */
export const DOMAIN_PLAYBOOKS: readonly PlaybookDefinition[] = [
  {
    domain: "web_marketing",
    label: "Marketing & Portfolio Website",
    description:
      "Landing pages, company websites, personal portfolios, and brochure/lead-gen sites.",
    positiveSignals: [
      "landing page",
      "company website",
      "company site",
      "marketing site",
      "marketing website",
      "business website",
      "portfolio",
      "brochure site",
      "agency website",
      "lead generation",
      "lead gen",
      "webflow",
      "wordpress",
      "framer",
      "cms",
      "sitemap",
      "hero section",
      "testimonials",
      "contact form",
      "seo",
      "domain",
      "hosting",
    ],
    negativeSignals: [
      "online store",
      "ecommerce",
      "e-commerce",
      "shopify",
      "woocommerce",
      "checkout",
      "shopping cart",
      "saas",
      "multi-tenant",
      "logo only",
    ],
    probes: [
      {
        id: "mkt_sitemap",
        domain: "web_marketing",
        bucket: "deliverables_pages",
        label: "Page List & Sitemap",
        priority: "P0",
        question:
          "Can you list the exact pages or sections needed (e.g., Home, About, Services, Pricing, Contact)?",
        checkKeywords: ["home", "about", "contact", "sitemap", "pages", "sections", "landing page"],
      },
      {
        id: "mkt_cms",
        domain: "web_marketing",
        bucket: "features",
        label: "CMS & Self-Editing Need",
        priority: "P1",
        question:
          "Do you need a CMS (e.g., blog, case studies, or editable text) so your team can update content without a developer?",
        checkKeywords: ["cms", "wordpress", "webflow", "sanity", "editable", "self-edit", "blog"],
      },
      {
        id: "mkt_domain_hosting",
        domain: "web_marketing",
        bucket: "responsibilities_content",
        label: "Domain & Hosting Ownership",
        priority: "P0",
        question:
          "Do you already own the domain and hosting account, or should setup and deployment be included?",
        checkKeywords: ["domain", "hosting", "vercel", "netlify", "dns", "godaddy", "namecheap"],
      },
      {
        id: "mkt_lead_capture",
        domain: "web_marketing",
        bucket: "features",
        label: "Lead Form & Analytics",
        priority: "P1",
        question:
          "Where should contact/lead form submissions be sent (email, CRM, WhatsApp), and do you need analytics tracking?",
        checkKeywords: ["contact form", "lead form", "crm", "analytics", "ga4", "pixel", "tracking"],
      },
    ],
  },
  {
    domain: "web_ecommerce",
    label: "E-Commerce & Online Store",
    description:
      "Online storefronts, product catalogs, Shopify/WooCommerce stores, and checkout/payment flows.",
    positiveSignals: [
      "ecommerce",
      "e-commerce",
      "online store",
      "online shop",
      "storefront",
      "shopify",
      "woocommerce",
      "magento",
      "products",
      "product catalog",
      "sku",
      "skus",
      "cart",
      "shopping cart",
      "checkout",
      "upi",
      "razorpay",
      "stripe",
      "paypal",
      "cod",
      "cash on delivery",
      "shipping",
      "inventory",
      "orders",
      "gst",
      "tax",
    ],
    negativeSignals: [
      "not a shop",
      "no store",
      "no ecommerce",
      "no e-commerce",
      "without payments",
      "no checkout",
      "brochure only",
    ],
    probes: [
      {
        id: "ecom_catalog_photos",
        domain: "web_ecommerce",
        bucket: "responsibilities_content",
        label: "Product Count & Photo Ownership",
        priority: "P0",
        question:
          "How many products/SKUs and variants will launch initially, and will you supply all product photos, prices, and descriptions?",
        checkKeywords: ["product photos", "photos", "images", "descriptions", "catalog supplied", "csv"],
      },
      {
        id: "ecom_payments",
        domain: "web_ecommerce",
        bucket: "features",
        label: "Payment Gateways & Checkout",
        priority: "P0",
        question:
          "Which exact payment gateways/methods must be integrated (e.g., Razorpay/Stripe for UPI/cards, COD, refunds) and who owns the merchant account?",
        checkKeywords: ["razorpay", "stripe", "paypal", "cashfree", "merchant account", "cod", "refund"],
      },
      {
        id: "ecom_shipping_tax",
        domain: "web_ecommerce",
        bucket: "constraints",
        label: "Shipping & Tax Rules",
        priority: "P0",
        question:
          "What shipping rules (flat rate, weight/pin-code slabs, courier partner like Shiprocket) and tax/GST invoice rules apply?",
        checkKeywords: ["shipping", "delivery", "shiprocket", "delhivery", "tax", "gst", "invoice"],
      },
      {
        id: "ecom_platform",
        domain: "web_ecommerce",
        bucket: "constraints",
        label: "Store Platform & Order Admin",
        priority: "P1",
        question:
          "Do you prefer a platform like Shopify/WooCommerce or a custom store, and what order-tracking or admin notifications are needed?",
        checkKeywords: ["shopify", "woocommerce", "custom store", "order tracking", "admin"],
      },
    ],
  },
  {
    domain: "web_saas_app",
    label: "SaaS, Dashboard & Booking Web App",
    description:
      "Web applications, client portals, booking systems, multi-role dashboards, and workflow tools.",
    positiveSignals: [
      "saas",
      "web app",
      "webapp",
      "dashboard",
      "admin panel",
      "portal",
      "client portal",
      "booking",
      "appointments",
      "scheduling",
      "calendar sync",
      "user roles",
      "role-based",
      "rbac",
      "authentication",
      "login",
      "signup",
      "subscription",
      "billing",
      "multi-tenant",
      "data migration",
      "api integration",
      "crm",
      "notifications",
    ],
    negativeSignals: [
      "static site",
      "brochure only",
      "no login",
      "no dashboard",
      "no backend",
      "logo only",
    ],
    probes: [
      {
        id: "saas_roles_auth",
        domain: "web_saas_app",
        bucket: "features",
        label: "User Roles & Authentication",
        priority: "P0",
        question:
          "Which user roles/permissions exist (e.g., Admin, Staff, Customer) and which login methods are required (email/password, OAuth, OTP)?",
        checkKeywords: ["roles", "permissions", "rbac", "oauth", "otp", "sso", "signup", "login"],
      },
      {
        id: "saas_workflow_depth",
        domain: "web_saas_app",
        bucket: "features",
        label: "Core Workflow Depth",
        priority: "P0",
        question:
          "What are the exact step-by-step rules for the core workflow (e.g., booking rules, timezones, cancellations, approvals, or notifications)?",
        checkKeywords: ["workflow", "cancellation", "timezone", "approval", "notifications", "calendar"],
      },
      {
        id: "saas_admin_migration",
        domain: "web_saas_app",
        bucket: "deliverables_pages",
        label: "Admin Views & Data Migration",
        priority: "P1",
        question:
          "What admin management views/reports are needed, and is there existing user or historical data to migrate?",
        checkKeywords: ["admin", "reports", "export", "csv", "migration", "import", "legacy"],
      },
      {
        id: "saas_stack_hosting",
        domain: "web_saas_app",
        bucket: "constraints",
        label: "Tech Stack & Infrastructure",
        priority: "P1",
        question:
          "Are there required tech stack, database, third-party API, or cloud hosting constraints?",
        checkKeywords: ["postgres", "supabase", "firebase", "aws", "vercel", "stack", "api"],
      },
    ],
  },
  {
    domain: "design_branding",
    label: "UI/UX Design & Brand Identity",
    description:
      "Logo design, Figma UI kits, mobile/web mockups, design systems, and brand identity packages.",
    positiveSignals: [
      "figma",
      "ui/ux",
      "ui design",
      "ux design",
      "wireframe",
      "wireframes",
      "mockup",
      "mockups",
      "prototype",
      "logo",
      "brand kit",
      "branding",
      "brand identity",
      "brand guidelines",
      "style guide",
      "color palette",
      "typography",
      "design system",
      "illustrations",
      "svg",
      "adobe xd",
      "sketch",
      "pitch deck",
      "social media kit",
    ],
    negativeSignals: [
      "no design needed",
      "already have figma",
      "development only",
      "backend only",
      "api only",
    ],
    probes: [
      {
        id: "des_source_formats",
        domain: "design_branding",
        bucket: "deliverables_pages",
        label: "Source File Formats",
        priority: "P0",
        question:
          "Which exact deliverable formats do you require (e.g., editable Figma link, SVG, PNG, PDF, AI/EPS)?",
        checkKeywords: ["figma", "svg", "pdf", "png", "ai", "eps", "source file", "editable"],
      },
      {
        id: "des_screen_concepts",
        domain: "design_branding",
        bucket: "deliverables_pages",
        label: "Screen or Concept Count",
        priority: "P0",
        question:
          "How many screens, breakpoints (desktop + mobile), or initial logo/brand concepts should be delivered?",
        checkKeywords: ["concepts", "screens", "breakpoints", "desktop", "mobile", "variations"],
      },
      {
        id: "des_revisions",
        domain: "design_branding",
        bucket: "definition_of_done",
        label: "Revision Rounds & Sign-Off",
        priority: "P0",
        question:
          "How many revision rounds are included, and what marks final design sign-off?",
        checkKeywords: ["revision", "revisions", "round", "rounds", "sign-off", "approval"],
      },
      {
        id: "des_assets_refs",
        domain: "design_branding",
        bucket: "responsibilities_content",
        label: "Brand Inputs & References",
        priority: "P1",
        question:
          "Will you provide existing copy, brand guidelines, fonts, or visual references before design starts?",
        checkKeywords: ["brand guidelines", "references", "inspiration", "fonts", "colors", "copy"],
      },
    ],
  },
  {
    domain: "general_software",
    label: "General / Unspecified Project",
    description:
      "Safe default for short, vague, or cross-domain requests; relies strictly on the 5 Universal Pillars with zero extra noise.",
    positiveSignals: [],
    negativeSignals: [],
    probes: [],
  },
] as const;

export const DOMAIN_PLAYBOOK_MAP: Readonly<Record<PlaybookDomain, PlaybookDefinition>> =
  DOMAIN_PLAYBOOKS.reduce(
    (acc, playbook) => {
      acc[playbook.domain] = playbook;
      return acc;
    },
    {} as Record<PlaybookDomain, PlaybookDefinition>,
  );

export function getPlaybookByDomain(domain: PlaybookDomain): PlaybookDefinition {
  return DOMAIN_PLAYBOOK_MAP[domain];
}
