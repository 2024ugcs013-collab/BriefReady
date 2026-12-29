import { MAX_INPUT_CHARS, type NormalizedInput } from "@/types/briefready";

const INVISIBLE_FORMAT_CHARS_RE = /[\u200B-\u200D\uFEFF]/g;
const NON_BREAKING_SPACE_RE = /\u00A0/g;
const HORIZONTAL_WHITESPACE_RUN_RE = /[ \t]{2,}/g;
const EXCESSIVE_NEWLINES_RE = /\n{3,}/g;

function sliceWithoutBrokenSurrogate(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }

  let end = maxChars;
  const lastCode = text.charCodeAt(end - 1);
  // Avoid splitting a UTF-16 surrogate pair (e.g. WhatsApp emoji at the 10k boundary).
  if (lastCode >= 0xd800 && lastCode <= 0xdbff && end > 1) {
    end -= 1;
  }

  return text.slice(0, end).trimEnd();
}

/**
 * Stage 1: Normalize raw client messages for deterministic downstream scanning
 * and exact quote verification.
 *
 * - Normalizes line endings and stray/invisible whitespace (common in WhatsApp/email pastes)
 * - Enforces the 10,000-character cap without splitting UTF-16 surrogate pairs
 * - Preserves casing, punctuation, and proper nouns verbatim
 */
export function normalizeInput(
  rawText: string,
  maxChars: number = MAX_INPUT_CHARS,
): NormalizedInput {
  const safeMaxChars = Math.max(0, Math.floor(maxChars));
  const safeRaw = typeof rawText === "string" ? rawText : "";
  const originalLength = safeRaw.length;

  const cleaned = safeRaw
    .replace(/\r\n?/g, "\n")
    .replace(INVISIBLE_FORMAT_CHARS_RE, "")
    .replace(NON_BREAKING_SPACE_RE, " ")
    .split("\n")
    .map((line) => line.trim().replace(HORIZONTAL_WHITESPACE_RUN_RE, " "))
    .join("\n")
    .replace(EXCESSIVE_NEWLINES_RE, "\n\n")
    .trim();

  const wasTruncated = cleaned.length > safeMaxChars;
  const normalizedText = wasTruncated
    ? sliceWithoutBrokenSurrogate(cleaned, safeMaxChars)
    : cleaned;

  return {
    rawText: safeRaw,
    normalizedText,
    originalLength,
    normalizedLength: normalizedText.length,
    wasTruncated,
  };
}
