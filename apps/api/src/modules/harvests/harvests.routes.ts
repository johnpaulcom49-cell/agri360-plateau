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

const createHarvestSchema = z
  .object({
    farmId: z.string().uuid(),
    farmCropId: z.string().uuid().optional(),
    harvestDate: z.string().date().default(new Date().toISOString().slice(0, 10)),
    quantity: z.number().positive().max(100_000_000),
    unit: z.enum(["kg", "tonne"]).default("kg"),
    observedCondition: z.enum(["excellent", "good", "fair", "poor"]).optional(),
    storageStatus: z.enum(["unrecorded", "stored", "sold", "transferred", "other"]).default("unrecorded"),
    notes: z.string().max(2000).optional(),
  })
  .strict();

const updateHarvestSchema = createHarvestSchema.partial().omit({ farmId: true }).strict();

const riskSchema = z
  .object({
    source: z.enum(["farmer_report", "ai_assistance", "expert", "manual"]),
    riskLevel: z.enum(["low", "moderate", "high", "unknown"]),
    observedConditions: z.array(z.string().max(160)).max(20).default([]),
    recommendationText: z.string().max(4000).optional(),
  })
  .strict();

const idParams = z.object({ id: z.string().uuid() });

const listQuery = paginationQuerySchema.extend({
  farmId: z.string().uuid().optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});

const calendarQuery = z.object({ from: z.string().date(), to: z.string().date() });

export function createHarvestsRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get(
    "/calendar",
    validate({ query: calendarQuery }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { from, to } = validatedQuery<z.infer<typeof calendarQuery>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("farm_crops")
        .select("id, expected_harvest_date, status, farms!inner(id, name, owner_id), crops(name)")
        .gte("expected_harvest_date", from)
        .lte("expected_harvest_date", to)
        .order("expected_harvest_date", { ascending: true });
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Harvest calendar could not be loaded.");
      sendSuccess(res, data ?? []);
    }),
  );

  router.get(
    "/",
    validate({ query: listQuery }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const query = validatedQuery<z.infer<typeof listQuery>>(res);
      let builder = deps.userClient(req.auth.token).from("harvests").select("*", { count: "exact" });
      if (query.farmId) builder = builder.eq("farm_id", query.farmId);
      if (query.from) builder = builder.gte("harvest_date", query.from);
      if (query.to) builder = builder.lte("harvest_date", query.to);

      const from = (query.page - 1) * query.pageSize;
      const { data, error, count } = await builder
        .order("harvest_date", { ascending: false })
        .range(from, from + query.pageSize - 1);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Harvests could not be loaded.");
      sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
    }),
  );

  router.post(
    "/",
    requireRoles("farmer"),
    validate({ body: createHarvestSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const input = validatedBody<z.infer<typeof createHarvestSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("harvests")
        .insert({
          farm_id: input.farmId,
          farm_crop_id: input.farmCropId ?? null,
          harvest_date: input.harvestDate,
          quantity: input.quantity,
          unit: input.unit,
          observed_condition: input.observedCondition ?? null,
          storage_status: input.storageStatus,
          recorded_by: req.auth.userId,
          notes: input.notes ?? null,
        })
        .select("*")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Harvest could not be recorded.");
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
        .from("harvests")
        .select("*, harvest_risk_assessments(*), farms(name, lga), farm_crops(crops(name))")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Harvest not found.");
      sendSuccess(res, data);
    }),
  );

  router.patch(
    "/:id",
    requireRoles("farmer"),
    validate({ params: idParams, body: updateHarvestSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const input = validatedBody<z.infer<typeof updateHarvestSchema>>(res);
      const patch: Record<string, unknown> = {};
      if (input.farmCropId !== undefined) patch.farm_crop_id = input.farmCropId;
      if (input.harvestDate !== undefined) patch.harvest_date = input.harvestDate;
      if (input.quantity !== undefined) patch.quantity = input.quantity;
      if (input.unit !== undefined) patch.unit = input.unit;
      if (input.observedCondition !== undefined) patch.observed_condition = input.observedCondition;
      if (input.storageStatus !== undefined) patch.storage_status = input.storageStatus;
      if (input.notes !== undefined) patch.notes = input.notes;

      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("harvests")
        .update(patch)
        .eq("id", id)
        .select("*")
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Harvest not found or not editable.");
      sendSuccess(res, data);
    }),
  );

  router.get(
    "/:id/risk-assessments",
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("harvest_risk_assessments")
        .select("*")
        .eq("harvest_id", id)
        .order("created_at", { ascending: false });
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Risk assessments could not be loaded.");
      sendSuccess(res, data ?? []);
    }),
  );

  router.post(
    "/:id/risk-assessments",
    requireRoles("farmer", "expert", "government_admin"),
    validate({ params: idParams, body: riskSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const input = validatedBody<z.infer<typeof riskSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("harvest_risk_assessments")
        .insert({
          harvest_id: id,
          source: input.source,
          risk_level: input.riskLevel,
          observed_conditions: input.observedConditions,
          recommendation_text: input.recommendationText ?? null,
          assessed_by: req.auth.userId,
        })
        .select("*")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Risk assessment could not be saved.");
      sendSuccess(res, data, 201);
    }),
  );

  router.post(
    "/:id/ai-risk-assessment",
    requireRoles("farmer", "expert", "government_admin"),
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const client = deps.userClient(req.auth.token);
      const { data: harvest, error } = await client
        .from("harvests")
        .select("id,harvest_date,quantity,unit,observed_condition,storage_status,farms(name),farm_crops(crops(name))")
        .eq("id", id)
        .maybeSingle();
      if (error || !harvest) throw new AppError(404, "NOT_FOUND", "Harvest not found.");

      const assessment = await deps.ai.assessHarvest({
        farmName: String((harvest as { farms?: { name?: string } }).farms?.name ?? "Unnamed farm"),
        cropName: (harvest as { farm_crops?: { crops?: { name?: string } } }).farm_crops?.crops?.name ?? null,
        harvestDate: String(harvest.harvest_date),
        quantity: Number(harvest.quantity),
        unit: String(harvest.unit),
        observedCondition: harvest.observed_condition ? String(harvest.observed_condition) : null,
        storageStatus: String(harvest.storage_status),
      });

      const { data, error: insertError } = await client
        .from("harvest_risk_assessments")
        .insert({
          harvest_id: id,
          source: "ai_assistance",
          risk_level: assessment.riskLevel,
          observed_conditions: assessment.observedConditions,
          recommendation_text: assessment.recommendationText,
          assessed_by: req.auth.userId,
          model_version: assessment.modelVersion,
          prompt_version: assessment.promptVersion,
        })
        .select("*")
        .single();
      if (insertError || !data) throw new AppError(400, "VALIDATION_ERROR", "AI risk assessment could not be saved.");
      sendSuccess(res, data, 201);
    }),
  );

  return router;
}
