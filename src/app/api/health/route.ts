import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Lightweight liveness probe for the web console.
 *
 * Returns 200 with a small JSON body when the Node runtime is alive.
 * Used by Netlify/monitoring and by smoke checks after a deploy.
 */
export async function GET() {
  return NextResponse.json(
    { status: "ok", service: "pharmaml-web-console" },
    { headers: { "Cache-Control": "no-store" } }
  );
}
