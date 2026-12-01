import cors from "cors";
import express from "express";
import type { RequestHandler } from "express";
import helmet from "helmet";
import type { AppConfig } from "../config/env.js";

export function securityMiddleware(config: AppConfig): RequestHandler[] {
  return [
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "https://maps.googleapis.com", "https://maps.gstatic.com"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          connectSrc: ["'self'", "https://*.supabase.co", "https://maps.googleapis.com"],
          imgSrc: ["'self'", "data:", "blob:", "https://*.supabase.co", "https://maps.googleapis.com", "https://maps.gstatic.com", "https://*.googleusercontent.com"],
          frameSrc: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: "same-site" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    }),
    cors({
      origin: config.frontendUrl,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "x-request-id"],
      maxAge: 600,
    }),
    express.json({
      limit: "11mb",
      verify: (req, _res, buffer) => {
        Object.defineProperty(req, "rawBody", {
          configurable: true,
          value: buffer.toString("utf8"),
        });
      },
    }),
  ];
}
