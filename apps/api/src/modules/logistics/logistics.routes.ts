import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { paginationMeta, sendSuccess } from "../../lib/response.js";
import { paginationQuerySchema, uuidSchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const idParams = z.object({ id: uuidSchema });
const providerSchema = z.object({
  businessName: z.string().min(3).max(200),
  serviceLgas: z.array(z.string().min(2).max(80)).min(1).max(100),
}).strict();
const vehicleSchema = z.object({
  vehicleType: z.enum(["truck", "van", "pickup", "trailer", "other"]),
  registrationNumber: z.string().min(3).max(40),
  capacityAmount: z.number().positive().max(100_000_000),
  capacityUnit: z.enum(["kg", "tonne"]).default("kg"),
  isAvailable: z.boolean().default(true),
}).strict();
const transportSchema = z.object({
  logisticsProviderId: uuidSchema.optional(),
  vehicleId: uuidSchema.optional(),
  originFarmId: uuidSchema,
  destinationType: z.enum(["buyer", "storage", "other"]),
  destinationAddressText: z.string().min(3).max(500),
  destinationLatitude: z.number().min(-90).max(90).optional(),
  destinationLongitude: z.number().min(-180).max(180).optional(),
  requestedDate: z.string().date(),
  goodsDescription: z.string().min(3).max(2000),
  estimatedQuantity: z.number().positive().max(100_000_000),
}).strict();

export function createLogisticsRouter(_deps: AppDeps): Router {
  const deps = _deps;
  const router = Router();

  router.get("/providers/mine", authenticate(deps.verifyToken), requireRoles("logistics_provider"), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { data, error } = await deps.userClient(req.auth.token)
      .from("logistics_providers")
      .select("*, logistics_vehicles(*)")
      .eq("profile_id", req.auth.userId)
      .maybeSingle();
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Your provider profile could not be loaded.");
    sendSuccess(res, data);
  }));

  router.get("/providers", validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await deps.anonClient.from("logistics_providers").select("*, logistics_vehicles(*)", { count: "exact" }).eq("status", "active").eq("verification_status", "approved").order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Logistics providers could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.post("/providers", authenticate(deps.verifyToken), requireRoles("logistics_provider"), validate({ body: providerSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof providerSchema>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("logistics_providers").insert({
      profile_id: req.auth.userId,
      business_name: input.businessName,
      service_lgas: input.serviceLgas,
      verification_status: "unverified",
      status: "inactive",
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Logistics provider could not be registered.");
    sendSuccess(res, data, 201);
  }));

  router.post("/vehicles", authenticate(deps.verifyToken), requireRoles("logistics_provider"), validate({ body: vehicleSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof vehicleSchema>>(res);
    const { data: provider } = await deps.userClient(req.auth.token).from("logistics_providers").select("id").eq("profile_id", req.auth.userId).maybeSingle();
    if (!provider) throw new ForbiddenError("Register a logistics provider profile first.");
    const { data, error } = await deps.userClient(req.auth.token).from("logistics_vehicles").insert({
      provider_id: provider.id,
      vehicle_type: input.vehicleType,
      registration_number: input.registrationNumber,
      capacity_amount: input.capacityAmount,
      capacity_unit: input.capacityUnit,
      is_available: input.isAvailable,
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Vehicle could not be registered.");
    sendSuccess(res, data, 201);
  }));

  router.patch("/vehicles/:id", authenticate(deps.verifyToken), requireRoles("logistics_provider"), validate({ params: idParams, body: z.object({ isAvailable: z.boolean() }).strict() }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<{ isAvailable: boolean }>(res);
    const { data: provider } = await deps.userClient(req.auth.token).from("logistics_providers").select("id").eq("profile_id", req.auth.userId).maybeSingle();
    if (!provider) throw new ForbiddenError();
    const { data, error } = await deps.userClient(req.auth.token).from("logistics_vehicles").update({ is_available: input.isAvailable }).eq("id", id).eq("provider_id", provider.id).select("*").maybeSingle();
    if (error || !data) throw new NotFoundError("Vehicle not found or not owned by this account.");
    sendSuccess(res, data);
  }));
  return router;
}
export function createTransportRouter(_deps: AppDeps): Router {
  const deps = _deps;
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.post("/", requireRoles("farmer"), validate({ body: transportSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof transportSchema>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("transportation_requests").insert({
      farmer_id: req.auth.userId,
      logistics_provider_id: input.logisticsProviderId ?? null,
      vehicle_id: input.vehicleId ?? null,
      origin_farm_id: input.originFarmId,
      destination_type: input.destinationType,
      destination_address_text: input.destinationAddressText,
      destination_latitude: input.destinationLatitude ?? null,
      destination_longitude: input.destinationLongitude ?? null,
      requested_date: input.requestedDate,
      goods_description: input.goodsDescription,
      estimated_quantity: input.estimatedQuantity,
      status: "requested",
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Transportation request could not be submitted.");
    sendSuccess(res, data, 201);
  }));

  router.get("/", validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    let builder = deps.userClient(req.auth.token).from("transportation_requests").select("*", { count: "exact" });
    if (req.auth.role === "farmer") builder = builder.eq("farmer_id", req.auth.userId);
    if (req.auth.role === "logistics_provider") {
      const { data: provider } = await deps.userClient(req.auth.token).from("logistics_providers").select("id").eq("profile_id", req.auth.userId).maybeSingle();
      builder = builder.eq("logistics_provider_id", provider?.id ?? "00000000-0000-0000-0000-000000000000");
    }
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await builder.order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Transportation requests could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.patch("/:id/status", requireRoles("farmer", "logistics_provider"), validate({ params: idParams, body: z.object({
    status: z.enum(["quoted", "accepted", "in_transit", "delivered", "cancelled"]),
    quotedAmount: z.number().min(0).optional(),
  }).strict() }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<{ status: string; quotedAmount?: number }>(res);
    const { data: current, error: currentError } = await deps.userClient(req.auth.token)
      .from("transportation_requests")
      .select("farmer_id,logistics_provider_id,status")
      .eq("id", id)
      .maybeSingle();
    if (currentError) throw new AppError(500, "INTERNAL_ERROR", "Transportation request status could not be checked.");
    if (!current) throw new NotFoundError("Transportation request not found or not editable.");

    const previousStatus = String(current.status);
    const nextStatus = input.status;
    const isQuote = nextStatus === "quoted";
    if (isQuote && input.quotedAmount === undefined) {
      throw new AppError(400, "VALIDATION_ERROR", "An assigned provider must include a quote amount.");
    }
    if (!isQuote && input.quotedAmount !== undefined) {
      throw new AppError(400, "VALIDATION_ERROR", "A quote amount can only be sent with a quote.");
    }
    const allowed = (req.auth.role === "logistics_provider" && (
        (["requested", "quoted"].includes(previousStatus) && nextStatus === "quoted")
        || (previousStatus === "accepted" && nextStatus === "in_transit")
        || (previousStatus === "in_transit" && nextStatus === "delivered")
        || (["requested", "quoted"].includes(previousStatus) && nextStatus === "cancelled")
      ))
      || (req.auth.role === "farmer" && (
        (previousStatus === "quoted" && nextStatus === "accepted")
        || (["requested", "quoted"].includes(previousStatus) && nextStatus === "cancelled")
        || (previousStatus === "in_transit" && nextStatus === "delivered")
      ));
    if (!allowed) throw new ConflictError("This transportation request status transition is not allowed.");

    const patch: Record<string, unknown> = { status: input.status };
    if (input.quotedAmount !== undefined) patch.quoted_amount = input.quotedAmount;
    let builder = deps.userClient(req.auth.token).from("transportation_requests").update(patch).eq("id", id);
    if (req.auth.role === "farmer") builder = builder.eq("farmer_id", req.auth.userId);
    if (req.auth.role === "logistics_provider") {
      const { data: provider } = await deps.userClient(req.auth.token).from("logistics_providers").select("id").eq("profile_id", req.auth.userId).maybeSingle();
      if (!provider) throw new ForbiddenError();
      builder = builder.eq("logistics_provider_id", provider.id);
    }
    const { data, error } = await builder.select("*").maybeSingle();
    if (error || !data) throw new NotFoundError("Transportation request not found or not editable.");
    sendSuccess(res, data);
  }));
  return router;
}
