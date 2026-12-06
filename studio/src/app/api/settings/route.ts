import { NextResponse } from "next/server";
import { connectionView, testConnection, updateConnection, type Update } from "@/lib/connection";

// Dev Studio connection (D-096). Local-only: src/proxy.ts refuses other hosts and cross-site POSTs.
export async function GET() {
  return NextResponse.json(connectionView());
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as Update | { action: "test" };
    if (body.action === "test") return NextResponse.json(await testConnection());
    return NextResponse.json(updateConnection(body));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't save." }, { status: 400 });
  }
}
