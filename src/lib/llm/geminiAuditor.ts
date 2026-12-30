import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";
import {
  buildAuditorSystemPrompt,
  buildAuditorUserPrompt,
  buildJsonRepairPrompt,
} from "@/lib/llm/prompt";
import {
  GEMINI_AUDIT_RESPONSE_SCHEMA,
  parseRawAuditJson,
} from "@/lib/llm/schema";
import type {
  PlaybookRetrievalResult,
  PreScanResult,
  RawAuditOutput,
} from "@/types/briefready";

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const DEFAULT_GEMINI_TIMEOUT_MS = 12_000;

export interface GeminiGenerateClient {
  generateContent: (
    params: GenerateContentParameters,
  ) => Promise<{ text?: string }>;
}

export interface RunGeminiAuditParams {
  normalizedText: string;
  preScan: PreScanResult;
  playbook: PlaybookRetrievalResult;
  previousAuditText?: string;
  apiKey?: string;
  model?: string;
  timeoutMs?: number;
  client?: GeminiGenerateClient;
}

export type GeminiAuditOutcome =
  | {
      ok: true;
      rawOutput: RawAuditOutput;
      model: string;
      latencyMs: number;
      retriedJsonRepair: boolean;
    }
  | {
      ok: false;
      reason: string;
      model: string;
      latencyMs: number;
      retriedJsonRepair: boolean;
    };

class AuditTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`Gemini request timed out after ${timeoutMs}ms.`);
    this.name = "AuditTimeoutError";
  }
}

function resolveTimeoutMs(explicitTimeoutMs?: number): number {
  if (
    typeof explicitTimeoutMs === "number" &&
    Number.isFinite(explicitTimeoutMs) &&
    explicitTimeoutMs > 0
  ) {
    return Math.floor(explicitTimeoutMs);
  }

  const envValue = process.env.GEMINI_TIMEOUT_MS;
  if (envValue) {
    const parsed = Number(envValue);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.floor(parsed);
    }
  }

  return DEFAULT_GEMINI_TIMEOUT_MS;
}

function resolveModelName(explicitModel?: string): string {
  const candidate = explicitModel ?? process.env.GEMINI_MODEL;
  if (candidate && candidate.trim().length > 0) {
    return candidate.trim();
  }
  return DEFAULT_GEMINI_MODEL;
}

function formatErrorReason(err: unknown, apiKey?: string): string {
  let message =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "Unknown Gemini API error.";

  if (apiKey && apiKey.length > 0) {
    message = message.split(apiKey).join("[REDACTED]");
  }
  return message;
}

function isTransientUnavailableError(err: unknown): boolean {
  const status =
    typeof err === "object" && err !== null && "status" in err
      ? (err as { status?: unknown }).status
      : undefined;
  if (status === 503) return true;
  const message =
    err instanceof Error
      ? err.message
      : typeof err === "string"
        ? err
        : "";
  return /\b503\b|UNAVAILABLE|high demand/i.test(message);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithTimeout(
  client: GeminiGenerateClient,
  params: Omit<GenerateContentParameters, "config"> & {
    config: NonNullable<GenerateContentParameters["config"]>;
  },
  remainingMs: number,
  totalTimeoutMs: number,
): Promise<string> {
  if (remainingMs <= 0) {
    throw new AuditTimeoutError(totalTimeoutMs);
  }

  const controller = new AbortController();
  let timerId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timerId = setTimeout(() => {
      controller.abort();
      reject(new AuditTimeoutError(totalTimeoutMs));
    }, remainingMs);
  });

  try {
    const response = await Promise.race([
      client.generateContent({
        ...params,
        config: {
          ...params.config,
          abortSignal: controller.signal,
        },
      }),
      timeoutPromise,
    ]);
    return typeof response.text === "string" ? response.text : "";
  } catch (err) {
    if (controller.signal.aborted && !(err instanceof AuditTimeoutError)) {
      throw new AuditTimeoutError(totalTimeoutMs);
    }
    throw err;
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

function buildAuditGenerationConfig(
  systemInstruction: string,
  temperature: number,
  model: string,
): NonNullable<GenerateContentParameters["config"]> {
  const supportsThinkingDisable = /gemini-2\.5-flash/i.test(model);
  return {
    systemInstruction,
    temperature,
    maxOutputTokens: 4096,
    responseMimeType: "application/json",
    responseJsonSchema: GEMINI_AUDIT_RESPONSE_SCHEMA,
    ...(supportsThinkingDisable
      ? { thinkingConfig: { thinkingBudget: 0 } }
      : {}),
  };
}

/**
 * Stage 4: Runs structured JSON extraction via Gemini (`@google/genai`)
 * with strict timeout enforcement (default 12s), Zod validation, and at most
 * 1 automatic JSON repair retry. Never throws uncaught exceptions.
 */
export async function runGeminiAudit(
  params: RunGeminiAuditParams,
): Promise<GeminiAuditOutcome> {
  const startedAt = Date.now();
  const model = resolveModelName(params.model);
  const timeoutMs = resolveTimeoutMs(params.timeoutMs);
  const deadline = startedAt + timeoutMs;

  const apiKey = (params.apiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  if (!params.client && apiKey.length === 0) {
    return {
      ok: false,
      reason: "GEMINI_API_KEY is not configured; using deterministic fallback.",
      model,
      latencyMs: Date.now() - startedAt,
      retriedJsonRepair: false,
    };
  }

  const client: GeminiGenerateClient =
    params.client ?? new GoogleGenAI({ apiKey }).models;
  const systemInstruction = buildAuditorSystemPrompt();
  const userPrompt = buildAuditorUserPrompt(
    params.normalizedText,
    params.preScan,
    params.playbook,
    params.previousAuditText,
  );

  let firstResponseText = "";
  const firstParams = {
    model,
    contents: userPrompt,
    config: buildAuditGenerationConfig(systemInstruction, 0.1, model),
  };
  try {
    firstResponseText = await generateWithTimeout(
      client,
      firstParams,
      deadline - Date.now(),
      timeoutMs,
    );
  } catch (err) {
    // Retry once on transient 503 / UNAVAILABLE spikes when sufficient timeout budget remains.
    if (isTransientUnavailableError(err) && deadline - Date.now() > 2500) {
      await delay(300);
      try {
        firstResponseText = await generateWithTimeout(
          client,
          firstParams,
          deadline - Date.now(),
          timeoutMs,
        );
      } catch (retryErr) {
        return {
          ok: false,
          reason: formatErrorReason(retryErr, apiKey),
          model,
          latencyMs: Date.now() - startedAt,
          retriedJsonRepair: false,
        };
      }
    } else {
      return {
        ok: false,
        reason: formatErrorReason(err, apiKey),
        model,
        latencyMs: Date.now() - startedAt,
        retriedJsonRepair: false,
      };
    }
  }

  const firstParsed = parseRawAuditJson(firstResponseText);
  if (firstParsed.ok) {
    return {
      ok: true,
      rawOutput: firstParsed.data,
      model,
      latencyMs: Date.now() - startedAt,
      retriedJsonRepair: false,
    };
  }

  // Perform at most 1 automatic JSON/Zod repair retry within remaining timeout budget.
  const repairPrompt = buildJsonRepairPrompt(
    firstResponseText,
    firstParsed.error,
    params.normalizedText,
  );
  let retryResponseText = "";
  try {
    retryResponseText = await generateWithTimeout(
      client,
      {
        model,
        contents: repairPrompt,
        config: buildAuditGenerationConfig(systemInstruction, 0, model),
      },
      deadline - Date.now(),
      timeoutMs,
    );
  } catch (err) {
    return {
      ok: false,
      reason: `JSON repair retry failed: ${formatErrorReason(err, apiKey)}`,
      model,
      latencyMs: Date.now() - startedAt,
      retriedJsonRepair: true,
    };
  }

  const retryParsed = parseRawAuditJson(retryResponseText);
  if (retryParsed.ok) {
    return {
      ok: true,
      rawOutput: retryParsed.data,
      model,
      latencyMs: Date.now() - startedAt,
      retriedJsonRepair: true,
    };
  }

  return {
    ok: false,
    reason: `Schema validation failed after 1 JSON repair retry (${retryParsed.stage}): ${retryParsed.error}`,
    model,
    latencyMs: Date.now() - startedAt,
    retriedJsonRepair: true,
  };
}
