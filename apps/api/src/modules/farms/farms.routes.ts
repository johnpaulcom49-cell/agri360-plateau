import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError } from "../../lib/errors.js";
import { paginationMeta, sendSuccess } from "../../lib/response.js";
import { paginationQuerySchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const createFarmSchema = z
  .object({
    name: z.string().min(2).max(160),
    farmType: z.enum(["crop", "mixed", "other"]).default("crop"),
    sizeHectares: z.number().positive().max(1_000_000),
    ownershipType: z.enum(["owned", "leased", "sharecropped", "other"]).default("owned"),
    addressText: z.string().max(300).optional(),
    lga: z.string().min(2).max(80),
    state: z.string().min(2).max(80).default("Plateau"),
  })
  .strict();

const updateFarmSchema = createFarmSchema.partial().strict();

const listQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["active", "inactive"]).optional(),
  lga: z.string().max(80).optional(),
});

const idParams = z.object({ id: z.string().uuid() });
const locationParams = z.object({ id: z.string().uuid(), locationId: z.string().uuid() });

const locationSchema = z
  .object({
    label: z.string().max(120).optional(),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    boundaryGeojson: z.record(z.string(), z.unknown()).optional(),
    isPrimary: z.boolean().default(false),
  })
  .strict();

export function createFarmsRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get(
    "/",
    validate({ query: listQuerySchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const query = validatedQuery<z.infer<typeof listQuerySchema>>(res);
      let builder = deps
        .userClient(req.auth.token)
        .from("farms")
        .select("*", { count: "exact" })
        .eq("owner_id", req.auth.userId)
        .is("deleted_at", null);

      if (query.status) builder = builder.eq("status", query.status);
      if (query.lga) builder = builder.eq("lga", query.lga);

      const from = (query.page - 1) * query.pageSize;
      const { data, error, count } = await builder
        .order("created_at", { ascending: false })
        .range(from, from + query.pageSize - 1);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Farms could not be loaded.");

      sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
    }),
  );

  router.post(
    "/",
    requireRoles("farmer"),
    validate({ body: createFarmSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const input = validatedBody<z.infer<typeof createFarmSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farms")
        .insert({
          owner_id: req.auth.userId,
          name: input.name,
          farm_type: input.farmType,
          size_hectares: input.sizeHectares,
          ownership_type: input.ownershipType,
          address_text: input.addressText ?? null,
          lga: input.lga,
          state: input.state,
        })
        .select("*")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Farm could not be created.");
      sendSuccess(res, data, 201);
    }),
  );

  router.get(
    "/:id",
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farms")
        .select("*, farm_locations(*), farm_crops(*, crops(name, category))")
        .eq("id", id)
        .is("deleted_at", null)
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Farm not found.");
      sendSuccess(res, data);
    }),
  );

  router.patch(
    "/:id",
    requireRoles("farmer"),
    validate({ params: idParams, body: updateFarmSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const input = validatedBody<z.infer<typeof updateFarmSchema>>(res);
      const patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.farmType !== undefined) patch.farm_type = input.farmType;
      if (input.sizeHectares !== undefined) patch.size_hectares = input.sizeHectares;
      if (input.ownershipType !== undefined) patch.ownership_type = input.ownershipType;
      if (input.addressText !== undefined) patch.address_text = input.addressText;
      if (input.lga !== undefined) patch.lga = input.lga;
      if (input.state !== undefined) patch.state = input.state;

      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farms")
        .update(patch)
        .eq("id", id)
        .eq("owner_id", req.auth.userId)
        .select("*")
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Farm not found or not editable.");
      sendSuccess(res, data);
    }),
  );

  router.delete(
    "/:id",
    requireRoles("farmer"),
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farms")
        .update({ deleted_at: new Date().toISOString(), status: "inactive" })
        .eq("id", id)
        .eq("owner_id", req.auth.userId)
        .select("id, status")
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Farm not found.");
      sendSuccess(res, { id: data.id, deleted: true });
    }),
  );

  router.get(
    "/:id/locations",
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farm_locations")
        .select("*")
        .eq("farm_id", id)
        .order("created_at", { ascending: true });
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Locations could not be loaded.");
      sendSuccess(res, data ?? []);
    }),
  );

  router.post(
    "/:id/locations",
    requireRoles("farmer"),
    validate({ params: idParams, body: locationSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const input = validatedBody<z.infer<typeof locationSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farm_locations")
        .insert({
          farm_id: id,
          label: input.label ?? null,
          latitude: input.latitude,
          longitude: input.longitude,
          boundary_geojson: input.boundaryGeojson ?? null,
          is_primary: input.isPrimary,
        })
        .select("*")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Location could not be saved.");
      sendSuccess(res, data, 201);
    }),
  );

  router.patch(
    "/:id/locations/:locationId",
    requireRoles("farmer"),
    validate({ params: locationParams, body: locationSchema.partial() }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { locationId } = validatedParams<z.infer<typeof locationParams>>(res);
      const input = validatedBody<z.infer<typeof locationSchema>>(res);
      const patch: Record<string, unknown> = {};
      if (input.label !== undefined) patch.label = input.label;
      if (input.latitude !== undefined) patch.latitude = input.latitude;
      if (input.longitude !== undefined) patch.longitude = input.longitude;
      if (input.boundaryGeojson !== undefined) patch.boundary_geojson = input.boundaryGeojson;
      if (input.isPrimary !== undefined) patch.is_primary = input.isPrimary;

      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farm_locations")
        .update(patch)
        .eq("id", locationId)
        .select("*")
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Location not found.");
      sendSuccess(res, data);
    }),
  );

  router.delete(
    "/:id/locations/:locationId",
    requireRoles("farmer"),
    validate({ params: locationParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { locationId } = validatedParams<z.infer<typeof locationParams>>(res);
      const { error } = await deps
        .userClient(req.auth.token)
        .from("farm_locations")
        .delete()
        .eq("id", locationId);
      if (error) throw new AppError(400, "VALIDATION_ERROR", "Location could not be removed.");
      sendSuccess(res, { id: locationId, deleted: true });
    }),
  );

  return router;
}
