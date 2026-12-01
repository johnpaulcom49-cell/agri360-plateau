import rateLimit, { type RateLimitRequestHandler } from "express-rate-limit";
import type { AppConfig } from "../config/env.js";

export function rateLimitMiddleware(config: AppConfig): RateLimitRequestHandler[] {
  return [
    rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.rateLimitMax,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      skip: (req) => req.path === "/health",
      message: {
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many requests. Please try again later." },
      },
    }),
    rateLimit({
      windowMs: 60_000,
      limit: 10,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      skip: (req) => !req.path.includes("/diagnoses/") || req.method !== "POST",
      message: {
        success: false,
        error: { code: "RATE_LIMITED", message: "Too many AI requests. Please try again later." },
      },
    }),
  ];
}
