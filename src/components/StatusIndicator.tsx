"use client";

import type { AuditCardStatus, ProvenanceStatus } from "@/types/briefready";

export type StatusVariant =
  | AuditCardStatus
  | "edited"
  | "tbc";

const STATUS_LABELS: Record<StatusVariant, string> = {
  confirmed: "Confirmed",
  edited: "Confirmed · Edited",
  unclear: "Unclear",
  missing: "Missing",
  tbc: "To be confirmed",
};

interface StatusIndicatorProps {
  variant: StatusVariant;
  label?: string;
}

export function provenanceToVariant(status: ProvenanceStatus): StatusVariant {
  switch (status) {
    case "confirmed_quote":
      return "confirmed";
    case "confirmed_edited":
      return "edited";
    case "to_be_confirmed":
      return "tbc";
  }
}

export default function StatusIndicator({ variant, label }: StatusIndicatorProps) {
  return (
    <span className={`status-badge status-badge--${variant}`}>
      <span className="status-dot" aria-hidden="true" />
      <span>{label ?? STATUS_LABELS[variant]}</span>
    </span>
  );
}
