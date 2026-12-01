import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { paginationMeta, sendSuccess } from "../../lib/response.js";
import { paginationQuerySchema, uuidSchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const idParams = z.object({ id: uuidSchema });
const facilitySchema = z.object({
  name: z.string().min(3).max(200),
  facilityType: z.enum(["warehouse", "silo", "cold_room", "other"]),
  addressText: z.string().min(3).max(500),
  lga: z.string().min(2).max(80),
  state: z.string().min(2).max(80).default("Plateau"),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  capacityTotal: z.number().positive().max(100_000_000),
  capacityUnit: z.enum(["kg", "tonne"]).default("kg"),
  amenities: z.array(z.string().max(160)).max(30).default([]),
  photoPaths: z.array(z.string().max(300)).max(8).default([]),
}).strict();

const availabilitySchema = z.object({
  availableFrom: z.string().date(),
  availableTo: z.string().date(),
  capacityAvailable: z.number().min(0).max(100_000_000),
  status: z.enum(["open", "held", "closed"]).default("open"),
}).strict();

const reservationSchema = z.object({
  facilityId: uuidSchema,
  availabilityId: uuidSchema,
  requestedCapacity: z.number().positive().max(100_000_000),
  requestedFrom: z.string().date(),
  requestedTo: z.string().date(),
  notes: z.string().max(4000).optional(),
}).strict();

export function createStorageRouter(_deps: AppDeps): Router {
  const deps = _deps;
  const router = Router();

  const facilityListQuery = paginationQuerySchema.extend({ lga: z.string().max(80).optional() });
  router.get("/facilities/mine", authenticate(deps.verifyToken), requireRoles("storage_manager"), validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await deps.userClient(req.auth.token)
      .from("storage_facilities")
      .select("*", { count: "exact" })
      .eq("manager_id", req.auth.userId)
      .order("created_at", { ascending: false })
      .range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Your facilities could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.get("/facilities", validate({ query: facilityListQuery }), asyncHandler(async (req, res) => {
    const query = validatedQuery<z.infer<typeof facilityListQuery>>(res);
    let builder = deps.anonClient.from("storage_facilities").select("*", { count: "exact" }).eq("status", "active").eq("verification_status", "approved");
    if (query.lga) builder = builder.ilike("lga", `%${query.lga}%`);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await builder.order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Storage facilities could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.post("/facilities", authenticate(deps.verifyToken), requireRoles("storage_manager"), validate({ body: facilitySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof facilitySchema>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("storage_facilities").insert({
      manager_id: req.auth.userId,
      name: input.name,
      facility_type: input.facilityType,
      address_text: input.addressText,
      lga: input.lga,
      state: input.state,
      latitude: input.latitude,
      longitude: input.longitude,
      capacity_total: input.capacityTotal,
      capacity_unit: input.capacityUnit,
      amenities: input.amenities,
      photo_paths: input.photoPaths,
      verification_status: "unverified",
      status: "inactive",
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Storage facility could not be registered.");
    sendSuccess(res, data, 201);
  }));

  router.get("/facilities/:id/availability", validate({ params: idParams }), asyncHandler(async (req, res) => {
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const { data, error } = await deps.anonClient.from("storage_availability").select("*").eq("facility_id", id).eq("status", "open").order("available_from", { ascending: true });
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Availability could not be loaded.");
    sendSuccess(res, data ?? []);
  }));

  router.get("/facilities/:id/availability/mine", authenticate(deps.verifyToken), requireRoles("storage_manager"), validate({ params: idParams }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const { data: facility } = await deps.userClient(req.auth.token)
      .from("storage_facilities")
      .select("id")
      .eq("id", id)
      .eq("manager_id", req.auth.userId)
      .maybeSingle();
    if (!facility) throw new NotFoundError("Facility not found.");
    const { data, error } = await deps.userClient(req.auth.token)
      .from("storage_availability")
      .select("*")
      .eq("facility_id", id)
      .order("available_from", { ascending: true });
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Availability could not be loaded.");
    sendSuccess(res, data ?? []);
  }));

  router.post("/facilities/:id/availability", authenticate(deps.verifyToken), requireRoles("storage_manager"), validate({ params: idParams, body: availabilitySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<z.infer<typeof availabilitySchema>>(res);
    if (input.availableTo <= input.availableFrom) throw new AppError(400, "VALIDATION_ERROR", "Availability end date must be after start date.");
    const { data: facility } = await deps.userClient(req.auth.token).from("storage_facilities").select("id").eq("id", id).eq("manager_id", req.auth.userId).maybeSingle();
    if (!facility) throw new ForbiddenError("This facility is not managed by this account.");
    const { data, error } = await deps.userClient(req.auth.token).from("storage_availability").insert({
      facility_id: id,
      available_from: input.availableFrom,
      available_to: input.availableTo,
      capacity_available: input.capacityAvailable,
      status: input.status,
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Availability could not be saved.");
    sendSuccess(res, data, 201);
  }));

  router.post("/reservations", authenticate(deps.verifyToken), requireRoles("farmer"), validate({ body: reservationSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof reservationSchema>>(res);
    if (input.requestedTo <= input.requestedFrom) throw new AppError(400, "VALIDATION_ERROR", "Reservation end date must be after start date.");
    const { data, error } = await deps.userClient(req.auth.token).from("storage_reservations").insert({
      facility_id: input.facilityId,
      availability_id: input.availabilityId,
      farmer_id: req.auth.userId,
      requested_capacity: input.requestedCapacity,
      requested_from: input.requestedFrom,
      requested_to: input.requestedTo,
      notes: input.notes ?? null,
      status: "requested",
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Reservation could not be submitted.");
    sendSuccess(res, data, 201);
  }));

  router.get("/reservations", authenticate(deps.verifyToken), validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    let builder = deps.userClient(req.auth.token).from("storage_reservations").select("*", { count: "exact" });
    if (req.auth.role === "farmer") builder = builder.eq("farmer_id", req.auth.userId);
    if (req.auth.role === "storage_manager") {
      const { data: facilities } = await deps.userClient(req.auth.token).from("storage_facilities").select("id").eq("manager_id", req.auth.userId);
      const ids = (facilities ?? []).map((row) => String(row.id));
      builder = builder.in("facility_id", ids);
    }
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await builder.order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Reservations could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.patch("/reservations/:id", authenticate(deps.verifyToken), requireRoles("storage_manager"), validate({ params: idParams, body: z.object({ status: z.enum(["approved", "declined", "completed"]), notes: z.string().max(4000).optional() }).strict() }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<{ status: "approved" | "declined" | "completed"; notes?: string }>(res);
    const { data: reservation } = await deps.userClient(req.auth.token).from("storage_reservations").select("id,facility_id").eq("id", id).maybeSingle();
    if (!reservation) throw new NotFoundError("Reservation not found.");
    const { data: facility } = await deps.userClient(req.auth.token).from("storage_facilities").select("id").eq("id", reservation.facility_id).eq("manager_id", req.auth.userId).maybeSingle();
    if (!facility) throw new ForbiddenError("This reservation is not managed by this account.");
    const { data, error } = await deps.userClient(req.auth.token).from("storage_reservations").update({
      status: input.status,
      notes: input.notes ?? null,
      decided_by: req.auth.userId,
      decided_at: new Date().toISOString(),
    }).eq("id", id).select("*").maybeSingle();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Reservation decision could not be saved.");
    sendSuccess(res, data);
  }));
  return router;
}
