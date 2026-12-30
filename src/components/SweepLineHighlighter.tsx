"use client";

import type { ReactNode } from "react";
import type { HighlightSpan } from "@/types/briefready";

interface SweepLineHighlighterProps {
  text: string;
  highlights: readonly HighlightSpan[];
  focusedAuditId: string | null;
  onSelectAuditId: (auditId: string) => void;
}

export default function SweepLineHighlighter({
  text,
  highlights,
  focusedAuditId,
  onSelectAuditId,
}: SweepLineHighlighterProps) {
  if (!text) {
    return null;
  }

  if (highlights.length === 0) {
    return <>{text}</>;
  }

  const ordered = [...highlights].sort((a, b) => a.start - b.start);
  const nodes: ReactNode[] = [];
  let cursor = 0;

  ordered.forEach((span) => {
    const start = Math.max(cursor, Math.min(text.length, span.start));
    const end = Math.max(start, Math.min(text.length, span.end));

    if (start > cursor) {
      nodes.push(<span key={`plain-${cursor}`}>{text.slice(cursor, start)}</span>);
    }

    if (end > start) {
      const isFocused =
        focusedAuditId !== null && span.linkedAuditIds.includes(focusedAuditId);
      const firstId = span.linkedAuditIds[0];
      const title =
        span.kind === "confirmed"
          ? `Confirmed client quote (${span.linkedAuditIds.length} linked) — click to inspect`
          : `Unclear wording (${span.linkedAuditIds.length} linked) — click to clarify`;

      nodes.push(
        <mark
          key={span.id}
          role="button"
          tabIndex={0}
          title={title}
          data-audit-ids={span.linkedAuditIds.join(",")}
          className={`hl-span hl-span--${span.kind}${isFocused ? " hl-span--focused" : ""}`}
          onClick={() => {
            if (firstId) onSelectAuditId(firstId);
          }}
          onKeyDown={(event) => {
            if ((event.key === "Enter" || event.key === " ") && firstId) {
              event.preventDefault();
              onSelectAuditId(firstId);
            }
          }}
        >
          {text.slice(start, end)}
        </mark>,
      );
      cursor = end;
    }
  });

  if (cursor < text.length) {
    nodes.push(<span key={`plain-end-${cursor}`}>{text.slice(cursor)}</span>);
  }

  return <>{nodes}</>;
}
