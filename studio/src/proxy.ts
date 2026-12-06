import { NextResponse, type NextRequest } from "next/server";

// Local only (D-089). Refuse any Host but localhost (stops DNS-rebinding pages from reaching Studio),
// and refuse cross-site POSTs (another site in your browser can't press Merge for you).
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export function proxy(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  if (!LOCAL.test(host)) return new NextResponse("Dev Studio only answers on localhost.", { status: 403 });
  if (req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (!origin || !LOCAL.test(new URL(origin).host)) return new NextResponse("Cross-site request refused.", { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: "/:path*" };
