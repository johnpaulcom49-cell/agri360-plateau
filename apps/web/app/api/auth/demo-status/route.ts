import { NextResponse } from "next/server";
import { localDemoAuthEnabled } from "@/lib/local-demo";

export function GET() {
  return NextResponse.json({ enabled: localDemoAuthEnabled }, {
    headers: { "cache-control": "no-store" },
  });
}
