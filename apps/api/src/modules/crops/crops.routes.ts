import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/response.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const listQuery = z.object({
  category: z.enum(["cereal", "legume", "root_tuber", "vegetable", "fruit", "cash_crop", "other"]).optional(),
  search: z.string().max(80).optional(),
});

const idParams = z.object({ id: z.string().uuid() });
const farmParams = z.object({ farmId: z.string().uuid() });

const farmCropSchema = z
  .object({
    cropId: z.string().uuid(),
    plantingDate: z.string().date().optional(),
    expectedHarvestDate: z.string().date().optional(),
    areaHectares: z.number().positive().optional(),
    status: z.enum(["planned", "growing", "harvested", "failed"]).default("planned"),
    notes: z.string().max(2000).optional(),
  })
  .strict();

export function createCropsRouter(deps: AppDeps): Router {
  const router = Router();

  router.get(
    "/farms/:farmId/crops",
    authenticate(deps.verifyToken),
    validate({ params: farmParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { farmId } = validatedParams<z.infer<typeof farmParams>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farm_crops")
        .select("*, crops(id, name, category, scientific_name)")
        .eq("farm_id", farmId)
        .order("created_at", { ascending: false });
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Farm crops could not be loaded.");
      sendSuccess(res, data ?? []);
    }),
  );

  router.post(
    "/farms/:farmId/crops",
    authenticate(deps.verifyToken),
    requireRoles("farmer"),
    validate({ params: farmParams, body: farmCropSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { farmId } = validatedParams<z.infer<typeof farmParams>>(res);
      const input = validatedBody<z.infer<typeof farmCropSchema>>(res);
      if (input.plantingDate && input.expectedHarvestDate && input.expectedHarvestDate < input.plantingDate) {
        throw new AppError(400, "VALIDATION_ERROR", "Expected harvest date cannot precede planting date.");
      }
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farm_crops")
        .insert({
          farm_id: farmId,
          crop_id: input.cropId,
          planting_date: input.plantingDate ?? null,
          expected_harvest_date: input.expectedHarvestDate ?? null,
          area_hectares: input.areaHectares ?? null,
          status: input.status,
          notes: input.notes ?? null,
        })
        .select("*, crops(name, category)")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Farm crop could not be registered.");
      sendSuccess(res, data, 201);
    }),
  );

  router.patch(
    "/farm-crops/:id",
    authenticate(deps.verifyToken),
    requireRoles("farmer"),
    validate({ params: idParams, body: farmCropSchema.partial() }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const input = validatedBody<z.infer<typeof farmCropSchema>>(res);
      const patch: Record<string, unknown> = {};
      if (input.cropId !== undefined) patch.crop_id = input.cropId;
      if (input.plantingDate !== undefined) patch.planting_date = input.plantingDate;
      if (input.expectedHarvestDate !== undefined) patch.expected_harvest_date = input.expectedHarvestDate;
      if (input.areaHectares !== undefined) patch.area_hectares = input.areaHectares;
      if (input.status !== undefined) patch.status = input.status;
      if (input.notes !== undefined) patch.notes = input.notes;

      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farm_crops")
        .update(patch)
        .eq("id", id)
        .select("*, crops(name)")
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Farm crop not found.");
      sendSuccess(res, data);
    }),
  );

  router.delete(
    "/farm-crops/:id",
    authenticate(deps.verifyToken),
    requireRoles("farmer"),
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { error } = await deps.userClient(req.auth.token).from("farm_crops").delete().eq("id", id);
      if (error) throw new AppError(400, "VALIDATION_ERROR", "Farm crop could not be removed.");
      sendSuccess(res, { id, deleted: true });
    }),
  );

  router.get(
    "/",
    validate({ query: listQuery }),
    asyncHandler(async (_req, res) => {
      const query = validatedQuery<z.infer<typeof listQuery>>(res);
      let builder = deps.anonClient.from("crops").select("id, slug, name, scientific_name, category").eq("is_active", true);
      if (query.category) builder = builder.eq("category", query.category);
      if (query.search) builder = builder.ilike("name", `%${query.search}%`);
      const { data, error } = await builder.order("name", { ascending: true }).limit(200);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Crops could not be loaded.");
      sendSuccess(res, data ?? []);
    }),
  );

  router.get(
    "/:id",
    validate({ params: idParams }),
    asyncHandler(async (_req, res) => {
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { data, error } = await deps.anonClient
        .from("crops")
        .select("id, slug, name, scientific_name, category")
        .eq("id", id)
        .eq("is_active", true)
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Crop not found.");
      sendSuccess(res, data);
    }),
  );

  return router;
}
