import { NextResponse } from "next/server";
import { z } from "zod";
import { executeAuditPipeline } from "@/lib/auditPipeline";
import { normalizeInput } from "@/lib/normalizeInput";
import { MAX_INPUT_CHARS } from "@/types/briefready";

export const dynamic = "force-dynamic";

const MAX_REQUEST_BYTES = 256 * 1024;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
} as const;

const AuditRequestSchema = z.object({
  rawText: z.string(),
  mode: z.enum(["auto", "offline_rules"]).optional(),
  privacyScrubbed: z.boolean().optional(),
  previousAuditText: z.string().optional(),
  previousConfirmedQuotes: z
    .array(z.string().max(MAX_INPUT_CHARS))
    .max(200)
    .optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_REQUEST_BYTES) {
      return NextResponse.json(
        { error: "Request payload exceeds maximum allowed size." },
        { status: 413, headers: NO_STORE_HEADERS },
      );
    }
  }

  let rawBodyText = "";
  try {
    rawBodyText = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Unable to read request body." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (Buffer.byteLength(rawBodyText, "utf8") > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { error: "Request payload exceeds maximum allowed size." },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  let rawBody: unknown;
  try {
    rawBody = JSON.parse(rawBodyText);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = AuditRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid request payload. Expected `{ rawText: string, mode?: 'auto' | 'offline_rules' }`.",
      },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  const normalizedPreview = normalizeInput(parsed.data.rawText);
  if (normalizedPreview.normalizedLength === 0) {
    return NextResponse.json(
      { error: "Client request text cannot be empty." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const result = await executeAuditPipeline(parsed.data);
    return NextResponse.json(result, {
      status: 200,
      headers: NO_STORE_HEADERS,
    });
  } catch {
    return NextResponse.json(
      { error: "Audit request could not be processed." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}
