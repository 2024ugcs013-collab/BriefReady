import { NextRequest, NextResponse } from "next/server";

interface AuditBody {
  rawText?: unknown;
}

export async function POST(request: NextRequest) {
  let body: AuditBody;

  try {
    body = (await request.json()) as AuditBody;
  } catch {
    return NextResponse.json(
      { error: "The request body must be valid JSON." },
      { status: 400 },
    );
  }

  if (typeof body.rawText !== "string" || body.rawText.trim().length === 0) {
    return NextResponse.json(
      { error: "rawText is required." },
      { status: 400 },
    );
  }

  return NextResponse.json(
    { error: "Audit processing is not configured." },
    { status: 501 },
  );
}