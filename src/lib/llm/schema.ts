import { z } from "zod";
import { BUCKET_KEYS, type RawAuditOutput } from "@/types/briefready";

export const BucketKeySchema = z.enum(BUCKET_KEYS);
export const LlmClaimStatusSchema = z.enum(["confirmed", "unclear"]);
export const QuestionPrioritySchema = z.enum(["P0", "P1"]);

const nonEmptyTrimmedString = z.string().min(1);

export const LlmExtractedItemSchema = z.object({
  id: nonEmptyTrimmedString,
  bucket: BucketKeySchema,
  status: LlmClaimStatusSchema,
  summary: nonEmptyTrimmedString,
  source_quote: nonEmptyTrimmedString,
  risk_reason: nonEmptyTrimmedString.optional(),
  is_deliverable: z.boolean().optional(),
});

export const LlmContradictionSchema = z.object({
  id: nonEmptyTrimmedString,
  bucket: BucketKeySchema,
  summary: nonEmptyTrimmedString,
  quote_a: nonEmptyTrimmedString,
  quote_b: nonEmptyTrimmedString,
  question: nonEmptyTrimmedString,
});

export const LlmMissingFlagSchema = z.object({
  id: nonEmptyTrimmedString,
  bucket: BucketKeySchema,
  pillar_or_probe_id: nonEmptyTrimmedString.optional(),
  label: nonEmptyTrimmedString,
  reason: nonEmptyTrimmedString,
  priority: QuestionPrioritySchema,
  question: nonEmptyTrimmedString,
});

export const LlmDraftQuestionSchema = z.object({
  id: nonEmptyTrimmedString,
  bucket: BucketKeySchema,
  priority: QuestionPrioritySchema,
  question: nonEmptyTrimmedString,
  linked_item_ids: z.array(nonEmptyTrimmedString).optional(),
});

export const RawAuditOutputSchema: z.ZodType<RawAuditOutput> = z.object({
  items: z.array(LlmExtractedItemSchema),
  contradictions: z.array(LlmContradictionSchema),
  missing: z.array(LlmMissingFlagSchema),
  questions: z.array(LlmDraftQuestionSchema),
  dismissed_smell_ids: z.array(nonEmptyTrimmedString).optional(),
});

const GEMINI_SUPPORTED_SCHEMA_KEYS = new Set([
  "$id",
  "$defs",
  "$ref",
  "$anchor",
  "type",
  "format",
  "title",
  "description",
  "enum",
  "items",
  "prefixItems",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "anyOf",
  "oneOf",
  "properties",
  "additionalProperties",
  "required",
]);

function sanitizeGeminiJsonSchema(node: unknown): unknown {
  if (Array.isArray(node)) {
    return node.map(sanitizeGeminiJsonSchema);
  }
  if (node === null || typeof node !== "object") {
    return node;
  }

  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
    if (!GEMINI_SUPPORTED_SCHEMA_KEYS.has(key)) {
      continue;
    }
    if (key === "properties" && value !== null && typeof value === "object") {
      const sanitizedProps: Record<string, unknown> = {};
      for (const [propName, propSchema] of Object.entries(
        value as Record<string, unknown>,
      )) {
        sanitizedProps[propName] = sanitizeGeminiJsonSchema(propSchema);
      }
      cleaned[key] = sanitizedProps;
    } else {
      cleaned[key] = sanitizeGeminiJsonSchema(value);
    }
  }
  return cleaned;
}

/**
 * Gemini-compatible JSON Schema derived directly from `RawAuditOutputSchema`
 * with unsupported JSON Schema keywords (e.g. `$schema`, `minLength`) stripped
 * per `@google/genai` `responseJsonSchema` contract.
 */
export const GEMINI_AUDIT_RESPONSE_SCHEMA: Record<string, unknown> =
  sanitizeGeminiJsonSchema(z.toJSONSchema(RawAuditOutputSchema)) as Record<
    string,
    unknown
  >;

export type RawAuditParseResult =
  | {
      ok: true;
      data: RawAuditOutput;
    }
  | {
      ok: false;
      stage: "empty" | "json_parse" | "zod_validation";
      error: string;
    };

function extractBalancedJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return null;
}

/**
 * Removes accidental markdown code fences (```json ... ```), including when
 * wrapped in surrounding prose, and extracts the first balanced JSON object.
 */
export function extractJsonObjectText(rawText: string): string {
  let cleaned = rawText.trim();
  const fencedMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fencedMatch && fencedMatch[1] !== undefined) {
    cleaned = fencedMatch[1].trim();
  }

  const balanced = extractBalancedJsonObject(cleaned);
  if (balanced !== null) {
    return balanced;
  }

  return cleaned;
}

export function formatZodIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 8)
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      return `${path}: ${issue.message}`;
    })
    .join("; ");
}

/**
 * Parses and strictly validates raw LLM text into `RawAuditOutput`.
 * Rejects whitespace-only quotes/summaries so downstream Stage 5 receives clean records.
 */
export function parseRawAuditJson(rawText: string): RawAuditParseResult {
  if (typeof rawText !== "string" || rawText.trim().length === 0) {
    return {
      ok: false,
      stage: "empty",
      error: "Model returned empty output.",
    };
  }

  const jsonText = extractJsonObjectText(rawText);
  let parsedUnknown: unknown;

  try {
    parsedUnknown = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      stage: "json_parse",
      error: err instanceof Error ? err.message : "Invalid JSON syntax.",
    };
  }

  const validated = RawAuditOutputSchema.safeParse(parsedUnknown);
  if (!validated.success) {
    return {
      ok: false,
      stage: "zod_validation",
      error: formatZodIssues(validated.error),
    };
  }

  const normalized: RawAuditOutput = {
    items: validated.data.items
      .filter(
        (item) =>
          item.id.trim().length > 0 &&
          item.summary.trim().length > 0 &&
          item.source_quote.trim().length > 0,
      )
      .map((item) => {
        const trimmedRisk = item.risk_reason?.trim();
        return {
          id: item.id.trim(),
          bucket: item.bucket,
          status: item.status,
          summary: item.summary.trim(),
          source_quote: item.source_quote,
          ...(trimmedRisk ? { risk_reason: trimmedRisk } : {}),
          ...(item.is_deliverable !== undefined
            ? { is_deliverable: item.is_deliverable }
            : {}),
        };
      }),
    contradictions: validated.data.contradictions
      .filter(
        (c) =>
          c.id.trim().length > 0 &&
          c.summary.trim().length > 0 &&
          c.quote_a.trim().length > 0 &&
          c.quote_b.trim().length > 0 &&
          c.question.trim().length > 0,
      )
      .map((c) => ({
        id: c.id.trim(),
        bucket: c.bucket,
        summary: c.summary.trim(),
        quote_a: c.quote_a,
        quote_b: c.quote_b,
        question: c.question.trim(),
      })),
    missing: validated.data.missing
      .filter(
        (m) =>
          m.id.trim().length > 0 &&
          m.label.trim().length > 0 &&
          m.question.trim().length > 0,
      )
      .map((m) => ({
        id: m.id.trim(),
        bucket: m.bucket,
        ...(m.pillar_or_probe_id?.trim()
          ? { pillar_or_probe_id: m.pillar_or_probe_id.trim() }
          : {}),
        label: m.label.trim(),
        reason:
          m.reason.trim() || "Requires client confirmation before scoping.",
        priority: m.priority,
        question: m.question.trim(),
      })),
    questions: validated.data.questions
      .filter((q) => q.id.trim().length > 0 && q.question.trim().length > 0)
      .map((q) => {
        const cleanedLinks = q.linked_item_ids
          ?.map((id) => id.trim())
          .filter((id) => id.length > 0);
        return {
          id: q.id.trim(),
          bucket: q.bucket,
          priority: q.priority,
          question: q.question.trim(),
          ...(cleanedLinks !== undefined ? { linked_item_ids: cleanedLinks } : {}),
        };
      }),
    ...(validated.data.dismissed_smell_ids
      ? {
          dismissed_smell_ids: validated.data.dismissed_smell_ids
            .map((id) => id.trim())
            .filter((id) => id.length > 0),
        }
      : {}),
  };

  return {
    ok: true,
    data: normalized,
  };
}
