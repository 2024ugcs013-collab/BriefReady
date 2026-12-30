"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowRight, Sparkles } from "lucide-react";

interface AuditButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  isLoading?: boolean;
  loadingText?: string;
  size?: "md" | "sm";
  showSparkle?: boolean;
  children: ReactNode;
}

export default function AuditButton({
  isLoading = false,
  loadingText = "Auditing scope...",
  size = "md",
  showSparkle = true,
  className = "",
  disabled,
  children,
  ...rest
}: AuditButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || isLoading}
      aria-busy={isLoading}
      className={`btn-audit${size === "sm" ? " btn-audit--sm" : ""} ${className}`.trim()}
    >
      {isLoading ? (
        <>
          <span className="btn-audit-spinner" aria-hidden="true" />
          <span>{loadingText}</span>
        </>
      ) : (
        <>
          {showSparkle && <Sparkles size={size === "sm" ? 15 : 17} aria-hidden="true" />}
          <span>{children}</span>
          <ArrowRight size={size === "sm" ? 15 : 17} aria-hidden="true" />
        </>
      )}
    </button>
  );
}
