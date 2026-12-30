import {
  BUCKET_META,
  PROVENANCE_LABELS,
  type ClientQuestion,
  type CompiledWorkspace,
  type CopyFormatMode,
} from "@/types/briefready";

export type FullBriefFormat = "markdown" | "plain";

export function formatFullBrief(
  workspace: CompiledWorkspace,
  format: FullBriefFormat = "markdown",
): string {
  const isMd = format === "markdown";
  const lines: string[] = [];

  if (isMd) {
    lines.push("# BriefReady — Verified Project Brief");
    lines.push("");
    lines.push(
      `> **Readiness:** ${workspace.readiness.score}% · **P0 Blockers:** ${workspace.readiness.p0Blockers} · **Confirmed:** ${workspace.readiness.confirmedCount} · **Unclear:** ${workspace.readiness.unclearCount} · **Missing:** ${workspace.readiness.missingCount}`,
    );
  } else {
    lines.push("BRIEFREADY — VERIFIED PROJECT BRIEF");
    lines.push(
      `Readiness: ${workspace.readiness.score}% | P0 Blockers: ${workspace.readiness.p0Blockers} | Confirmed: ${workspace.readiness.confirmedCount} | Unclear: ${workspace.readiness.unclearCount} | Missing: ${workspace.readiness.missingCount}`,
    );
  }
  lines.push("");

  workspace.briefSections.forEach((section, idx) => {
    lines.push(
      isMd
        ? `## ${idx + 1}. ${section.label}`
        : `${idx + 1}. ${section.label.toUpperCase()}`,
    );
    for (const slot of section.slots) {
      const provTag = PROVENANCE_LABELS[slot.provenance];
      if (isMd) {
        const quotePart = slot.sourceQuote ? ` — _"${slot.sourceQuote}"_` : "";
        lines.push(`- **${slot.label}:** ${slot.value} \`[${provTag}]\`${quotePart}`);
      } else {
        const quotePart = slot.sourceQuote ? ` ("${slot.sourceQuote}")` : "";
        lines.push(`- ${slot.label}: ${slot.value} [${provTag}]${quotePart}`);
      }
    }
    lines.push("");
  });

  lines.push(isMd ? "## Confirmed Deliverables Checklist" : "CONFIRMED DELIVERABLES CHECKLIST");
  if (workspace.deliverablesChecklist.length === 0) {
    lines.push(
      isMd
        ? "_No confirmed deliverables yet — unconfirmed items are strictly excluded._"
        : "No confirmed deliverables yet (unconfirmed items are strictly excluded).",
    );
  } else {
    for (const item of workspace.deliverablesChecklist) {
      const mark = item.checked ? "x" : " ";
      const provTag = PROVENANCE_LABELS[item.provenance];
      if (isMd) {
        const quotePart = item.sourceQuote ? ` — _"${item.sourceQuote}"_` : "";
        lines.push(`- [${mark}] ${item.text} \`[${provTag}]\`${quotePart}`);
      } else {
        const quotePart = item.sourceQuote ? ` ("${item.sourceQuote}")` : "";
        lines.push(`[${mark}] ${item.text} [${provTag}]${quotePart}`);
      }
    }
  }
  lines.push("");

  const openQuestions = workspace.clientQuestions.filter((q) => !q.resolved);
  lines.push(isMd ? "## Open Client Clarification Questions" : "OPEN CLIENT CLARIFICATION QUESTIONS");
  if (openQuestions.length === 0) {
    lines.push(isMd ? "_All clarification questions resolved._" : "All clarification questions resolved.");
  } else {
    openQuestions.forEach((q, idx) => {
      if (isMd) {
        lines.push(
          `${idx + 1}. **${q.priority}** · _${BUCKET_META[q.bucket].label}_ — ${q.question}`,
        );
      } else {
        lines.push(`${idx + 1}. [${q.priority}] (${BUCKET_META[q.bucket].label}) ${q.question}`);
      }
    });
  }

  return lines.join("\n");
}

function activeQuestions(questions: readonly ClientQuestion[]): ClientQuestion[] {
  return questions.filter((q) => !q.resolved);
}

export function formatForWhatsAppSlack(
  questions: readonly ClientQuestion[],
  readinessScore?: number,
): string {
  const open = activeQuestions(questions);
  if (open.length === 0) {
    return "All scope clarification questions are resolved. We're aligned and ready to kick off!";
  }

  const lines: string[] = [
    "Hi! Quick scope check before we lock in the plan" +
      (readinessScore !== undefined ? ` (current brief clarity: ${readinessScore}%)` : "") +
      ":",
    "",
  ];

  open.forEach((q, idx) => {
    const tag = q.priority === "P0" ? "[BLOCKER]" : "[CLARIFY]";
    lines.push(`${idx + 1}. *${tag}* ${q.question}`);
  });

  lines.push("");
  lines.push("Once you confirm these, I'll finalize the exact deliverables & timeline.");
  return lines.join("\n");
}

/**
 * Formats client clarification questions as a polite, structured client email.
 */
export function formatForEmail(
  questions: readonly ClientQuestion[],
  readinessScore?: number,
): string {
  const open = activeQuestions(questions);
  const p0 = open.filter((q) => q.priority === "P0");
  const p1 = open.filter((q) => q.priority === "P1");

  const lines: string[] = [
    "Subject: Quick Scope Confirmation Before We Begin",
    "",
    "Hi [Client Name],",
    "",
    "Thanks for sharing the project details! To make sure our proposal, timeline, and deliverables match your exact expectations (with zero guesswork), could you clarify the following" +
      (readinessScore !== undefined ? ` (current clarity score: ${readinessScore}%)` : "") +
      "?",
    "",
  ];

  if (p0.length > 0) {
    lines.push("Must-confirm before kickoff (P0):");
    p0.forEach((q, idx) => {
      lines.push(`${idx + 1}. [${BUCKET_META[q.bucket].label}] ${q.question}`);
    });
    lines.push("");
  }

  if (p1.length > 0) {
    lines.push("Helpful clarifications (P1):");
    p1.forEach((q, idx) => {
      lines.push(`${idx + 1}. [${BUCKET_META[q.bucket].label}] ${q.question}`);
    });
    lines.push("");
  }

  if (open.length === 0) {
    lines.push("No open questions remain — every item has been confirmed.");
    lines.push("");
  }

  lines.push("As soon as we have your answers, I'll send over the locked scope brief.");
  lines.push("");
  lines.push("Best regards,");
  lines.push("[Your Name]");
  return lines.join("\n");
}

/**
 * Formats client questions (and optional brief summary) as clean Markdown.
 */
export function formatForMarkdown(
  questions: readonly ClientQuestion[],
  workspace?: CompiledWorkspace,
): string {
  const open = activeQuestions(questions);
  const lines: string[] = ["## Client Scope Clarification Questions", ""];

  if (workspace) {
    lines.push(
      `> **Readiness:** ${workspace.readiness.score}% · **P0 Blockers:** ${workspace.readiness.p0Blockers} · **Confirmed:** ${workspace.readiness.confirmedCount} · **Unclear:** ${workspace.readiness.unclearCount} · **Missing:** ${workspace.readiness.missingCount}`,
    );
    lines.push("");
  }

  if (open.length === 0) {
    lines.push("_All questions resolved._");
  } else {
    open.forEach((q) => {
      lines.push(
        `- [ ] **${q.priority}** · _${BUCKET_META[q.bucket].label}_ — ${q.question}`,
      );
      if (q.rationale) {
        lines.push(`  - _Why it matters:_ ${q.rationale}`);
      }
    });
  }

  if (workspace && workspace.deliverablesChecklist.length > 0) {
    lines.push("");
    lines.push("### Confirmed Deliverables (Quote-Grounded)");
    workspace.deliverablesChecklist.forEach((item) => {
      const mark = item.checked ? "x" : " ";
      lines.push(`- [${mark}] ${item.text}`);
    });
  }

  return lines.join("\n");
}

export function formatQuestionsByMode(
  mode: CopyFormatMode,
  questions: readonly ClientQuestion[],
  workspace?: CompiledWorkspace,
): string {
  switch (mode) {
    case "whatsapp_slack":
      return formatForWhatsAppSlack(questions, workspace?.readiness.score);
    case "email":
      return formatForEmail(questions, workspace?.readiness.score);
    case "markdown":
      return formatForMarkdown(questions, workspace);
  }
}

/**
 * Safely copies text to the clipboard with a fallback for restricted environments.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }

  try {
    if (typeof document === "undefined") return false;
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
