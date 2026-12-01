import { NextResponse } from "next/server";
import { localDemoAuthEnabled } from "@/lib/local-demo";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4000";

export async function POST(request: Request) {
  if (localDemoAuthEnabled) {
    return NextResponse.json({
      success: false,
      error: { code: "DEMO_MODE", message: "Local demo mode does not create accounts. Sign in with one of the sample demo accounts." },
    }, { status: 409 });
  }

  const body = await request.text();
  let response: Response;
  try {
    response = await fetch(`${API_ORIGIN}/api/v1/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    const message = process.env.NODE_ENV === "production"
      ? "The registration service is temporarily unavailable."
      : "The registration API is not reachable. Configure Supabase in apps/api/.env, then restart the development services.";
    return NextResponse.json({
      success: false,
      error: { code: "API_UNAVAILABLE", message },
    }, { status: 502 });
  }
  const payload = await response.json().catch(() => ({
    success: false,
    error: { code: "NETWORK_ERROR", message: "The registration service returned an invalid response." },
  }));
  return NextResponse.json(payload, { status: response.status });
}
