import type { Request } from "express";

export function authHeader(value: string | undefined): string | null {
  if (!value) return null;
  const match = /^Bearer\s+([^\s]+)$/i.exec(value.trim());
  return match?.[1] ?? null;
}

export function clientIp(req: Request): string | undefined {
  const forwarded = req.header("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim();
  return req.socket.remoteAddress ?? undefined;
}

export function userAgent(req: Request): string | undefined {
  return req.header("user-agent");
}
