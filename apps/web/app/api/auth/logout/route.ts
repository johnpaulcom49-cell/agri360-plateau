import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { isLocalDemoToken } from "@/lib/local-demo";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4000";
const COOKIE_NAME = "agri360_token";

export async function POST() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (token && !isLocalDemoToken(token)) {
    await fetch(`${API_ORIGIN}/api/v1/auth/logout`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    }).catch(() => undefined);
  }
  cookieStore.delete(COOKIE_NAME);
  return NextResponse.json({ success: true, data: { loggedOut: true } });
}
