"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  HelpCircle,
} from "lucide-react";
import type { AuditCardStatus, ProvenanceStatus } from "@/types/briefready";

export type StatusVariant = AuditCardStatus | "edited" | "tbc";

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
  const Icon =
    variant === "confirmed"
      ? CheckCircle2
      : variant === "edited"
        ? Edit3
        : variant === "unclear"
          ? AlertTriangle
          : HelpCircle;

  return (
    <span className={`status-badge status-badge--${variant}`}>
      <Icon size={12} strokeWidth={2.4} aria-hidden="true" />
      <span>{label ?? STATUS_LABELS[variant]}</span>
    </span>
  );
}
