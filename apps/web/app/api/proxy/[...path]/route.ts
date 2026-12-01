import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { getDemoUserFromToken } from "@/lib/local-demo";

const API_ORIGIN = process.env.API_ORIGIN ?? "http://localhost:4000";
const COOKIE_NAME = "agri360_token";

type RouteContext = { params: Promise<{ path: string[] }> };

async function forward(request: NextRequest, { params }: RouteContext): Promise<Response> {
  const { path } = await params;
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  const demoUser = getDemoUserFromToken(token);
  if (demoUser) {
    if (request.method === "GET" && path.join("/") === "v1/auth/me") {
      return Response.json({ success: true, data: demoUser }, {
        headers: { "cache-control": "no-store" },
      });
    }
    return Response.json({
      success: false,
      error: {
        code: "DEMO_DATA_UNAVAILABLE",
        message: "This local demo has no connected API or live data. Configure Supabase and the API to use platform features.",
      },
    }, { status: 503, headers: { "cache-control": "no-store" } });
  }

  const apiPath = path[0] === "v1" ? path.slice(1) : path;
  const target = `${API_ORIGIN}/api/v1/${apiPath.join("/")}${request.nextUrl.search}`;

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  if (token) headers.set("authorization", `Bearer ${token}`);

  const upstream = await fetch(target, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer(),
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  }).catch(() =>
    new Response(
      JSON.stringify({
        success: false,
        error: {
          code: "API_UNAVAILABLE",
          message: "The platform API is temporarily unavailable.",
        },
      }),
      { status: 502, headers: { "content-type": "application/json" } },
    ),
  );

  return new Response(upstream.body, {
    status: upstream.status,
    headers: {
      "content-type": upstream.headers.get("content-type") ?? "application/json",
      "cache-control": "no-store",
    },
  });
}

export const GET = forward;
export const POST = forward;
export const PATCH = forward;
export const PUT = forward;
export const DELETE = forward;
