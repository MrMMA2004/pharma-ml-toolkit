import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { bridgeErrorResponse, runPythonBridge } from "@/lib/python-bridge";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * One POST route for the retired-GUI parity workbench cards.  The action
 * field selects the handler in scripts/studio_bridge.py; each handler
 * validates its own payload and returns strict JSON (or an {"error"} body
 * with a 400/500 status).
 */
const bodySchema = z
  .object({
    action: z.enum([
      "dl_train",
      "structures",
      "descriptors",
      "similarity",
      "selfies",
      "scoring",
      "pose_rmsd",
      "pocket",
      "receptor_prep",
      "campaign_plan",
      "genetic",
      "rl",
      "validation",
      "uncertainty",
      "environment",
      "manifest",
      "export_docx",
    ]),
  })
  .passthrough();

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid request body.",
        detail: parsed.error.issues.map(
          (issue) => `${issue.path.join(".") || "body"}: ${issue.message}`,
        ),
      },
      { status: 400 },
    );
  }
  try {
    const result = await runPythonBridge({
      script: "studio_bridge.py",
      payload: parsed.data,
      timeoutMs: 180_000,
    });
    return NextResponse.json(result);
  } catch (err) {
    const mapped = bridgeErrorResponse(err);
    if (mapped) {
      return NextResponse.json(mapped.body, { status: mapped.status });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Studio bridge request failed." },
      { status: 500 },
    );
  }
}
