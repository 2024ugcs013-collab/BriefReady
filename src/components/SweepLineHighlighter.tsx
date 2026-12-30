"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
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
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focusedAuditId || !containerRef.current) return;
    const marks = containerRef.current.querySelectorAll<HTMLElement>(
      "mark[data-quote-ids]",
    );
    for (const mark of marks) {
      const ids = (mark.getAttribute("data-quote-ids") ?? "").split(",");
      if (ids.includes(focusedAuditId)) {
        mark.scrollIntoView({ behavior: "smooth", block: "center" });
        break;
      }
    }
  }, [focusedAuditId]);

  if (!text) {
    return null;
  }

  if (highlights.length === 0) {
    return <div ref={containerRef}>{text}</div>;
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
      const joinedIds = span.linkedAuditIds.join(",");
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
          aria-label={title}
          data-audit-ids={joinedIds}
          data-quote-ids={joinedIds}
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
          <span className="hl-icon" aria-hidden="true">
            {span.kind === "confirmed" ? (
              <CheckCircle2 size={11} strokeWidth={2.5} />
            ) : (
              <AlertTriangle size={11} strokeWidth={2.5} />
            )}
          </span>
          {text.slice(start, end)}
        </mark>,
      );
      cursor = end;
    }
  });

  if (cursor < text.length) {
    nodes.push(<span key={`plain-end-${cursor}`}>{text.slice(cursor)}</span>);
  }

  return <div ref={containerRef}>{nodes}</div>;
}
