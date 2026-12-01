import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/response.js";
import { authenticate } from "../../middleware/authenticate.js";

const addressSchema = z.object({ address: z.string().min(3).max(500) }).strict();
const routeSchema = z.object({
  origin: z.string().min(3).max(500),
  destination: z.string().min(3).max(500),
}).strict();

async function mapsGet<T>(url: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new AppError(502, "MAPS_UNAVAILABLE", "Google Maps could not be reached.");
  }
  if (!response.ok) throw new AppError(502, "MAPS_ERROR", "Google Maps returned an unsuccessful response.");
  return await response.json() as T;
}

export function createMapsRouter(deps: AppDeps): Router {
  const router = Router();

  router.get("/config", (_req, res) => {
    sendSuccess(res, {
      configured: Boolean(deps.config.googleMapsBrowserKey),
      browserKey: deps.config.googleMapsBrowserKey || null,
      note: deps.config.googleMapsBrowserKey
        ? "Browser key must be restricted to this website and required Maps APIs."
        : "Google Maps browser key is not configured.",
    });
  });

  router.use(authenticate(deps.verifyToken));

  router.post("/geocode", asyncHandler(async (req, res) => {
    const parsed = addressSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "A valid address is required.");
    if (!deps.config.googleMapsServerKey) {
      sendSuccess(res, { configured: false, result: null, note: "Google Maps server key is not configured." });
      return;
    }
    const url = new URL("https://maps.googleapis.com/maps/api/geocode/json");
    url.searchParams.set("address", parsed.data.address);
    url.searchParams.set("key", deps.config.googleMapsServerKey);
    const payload = await mapsGet<{ status: string; results: unknown[] }>(url.toString());
    if (payload.status !== "OK") sendSuccess(res, { configured: true, result: null, status: payload.status });
    else sendSuccess(res, { configured: true, result: payload.results[0] ?? null, status: payload.status });
  }));

  router.post("/directions", asyncHandler(async (req, res) => {
    const parsed = routeSchema.safeParse(req.body);
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Valid origin and destination addresses are required.");
    if (!deps.config.googleMapsServerKey) {
      sendSuccess(res, { configured: false, route: null, note: "Google Maps server key is not configured." });
      return;
    }
    const url = new URL("https://maps.googleapis.com/maps/api/directions/json");
    url.searchParams.set("origin", parsed.data.origin);
    url.searchParams.set("destination", parsed.data.destination);
    url.searchParams.set("key", deps.config.googleMapsServerKey);
    const payload = await mapsGet<{ status: string; routes: unknown[] }>(url.toString());
    sendSuccess(res, {
      configured: true,
      status: payload.status,
      route: payload.status === "OK" ? payload.routes[0] ?? null : null,
    });
  }));

  return router;
}
