import {
  BUCKET_META,
  type ClientQuestion,
  type CompiledWorkspace,
  type CopyFormatMode,
} from "@/types/briefready";

function activeQuestions(questions: readonly ClientQuestion[]): ClientQuestion[] {
  return questions.filter((q) => !q.resolved);
}

/**
 * Formats client clarification questions for WhatsApp / Slack (concise, scannable).
 */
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
