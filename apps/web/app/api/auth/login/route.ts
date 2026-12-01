import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDemoAccount, localDemoAuthEnabled, localDemoPassword, localDemoTokenPrefix } from "@/lib/local-demo";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4000";
const COOKIE_NAME = "agri360_token";

export async function POST(request: Request) {
  if (localDemoAuthEnabled) {
    const body = await request.json().catch(() => null) as { email?: string; password?: string } | null;
    const user = body?.email ? getDemoAccount(body.email) : null;
    if (!user || body?.password !== localDemoPassword) {
      return NextResponse.json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Use a listed local demo account and the shared demo password." },
      }, { status: 401 });
    }

    (await cookies()).set({
      name: COOKIE_NAME,
      value: `${localDemoTokenPrefix}${user.role}`,
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      path: "/",
      maxAge: 60 * 60 * 4,
    });
    return NextResponse.json({ success: true, data: { user } });
  }

  const body = await request.text();
  let response: Response;
  try {
    response = await fetch(`${API_ORIGIN}/api/v1/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    const message = process.env.NODE_ENV === "production"
      ? "The authentication service is temporarily unavailable."
      : "The authentication API is not reachable. Configure Supabase in apps/api/.env, then restart the development services.";
    return NextResponse.json({
      success: false,
      error: { code: "API_UNAVAILABLE", message },
    }, { status: 502 });
  }
  const payload = await response.json().catch(() => ({
    success: false,
    error: { code: "NETWORK_ERROR", message: "The authentication service returned an invalid response." },
  }));

  if (response.ok && payload?.success && payload.data?.accessToken) {
    (await cookies()).set({
      name: COOKIE_NAME,
      value: payload.data.accessToken,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  }

  return NextResponse.json(payload, { status: response.status });
}
