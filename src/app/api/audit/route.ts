import { NextResponse } from "next/server";
import { z } from "zod";
import { executeAuditPipeline } from "@/lib/auditPipeline";
import { normalizeInput } from "@/lib/normalizeInput";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
} as const;

const AuditRequestSchema = z.object({
  rawText: z.string(),
  mode: z.enum(["auto", "offline_rules"]).optional(),
  privacyScrubbed: z.boolean().optional(),
  previousAuditText: z.string().optional(),
  previousConfirmedQuotes: z.array(z.string()).optional(),
});

export async function POST(request: Request): Promise<NextResponse> {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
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

  const result = await executeAuditPipeline(parsed.data);
  return NextResponse.json(result, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}
