import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { paginationQuerySchema, uuidSchema } from "../../lib/validation.js";
import { sendSuccess, paginationMeta } from "../../lib/response.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const idParams = z.object({ id: uuidSchema });
const imageSchema = z
  .object({
    storagePath: z.string().min(1).max(300).regex(/^[0-9a-f-]+\/[A-Za-z0-9._-]+$/),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    sizeBytes: z.number().int().positive().max(10485760),
  })
  .strict();

const createDiagnosisSchema = z
  .object({
    cropId: uuidSchema,
    farmId: uuidSchema.optional(),
    farmCropId: uuidSchema.optional(),
    symptomsText: z.string().min(10).max(2000),
    images: z.array(imageSchema).min(1).max(4),
  })
  .strict();

const listQuerySchema = paginationQuerySchema.extend({
  status: z.enum(["draft", "completed", "escalated", "closed"]).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});

const requestExpertSchema = z
  .object({ notes: z.string().max(1000).optional() })
  .strict();

const assignSchema = z
  .object({
    diagnosisId: uuidSchema,
    expertProfileId: uuidSchema,
    notes: z.string().max(1000).optional(),
  })
  .strict();

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = await blob.arrayBuffer();
  return Buffer.from(bytes).toString("base64");
}

export function createDiagnosesRouter(deps: AppDeps): Router {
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
        .from("crop_diagnoses")
        .select("id, crop_id, symptoms_text, status, is_lab_confirmed, created_at, updated_at", { count: "exact" });
      if (query.status) builder = builder.eq("status", query.status);
      if (query.from) builder = builder.gte("created_at", query.from);
      if (query.to) builder = builder.lte("created_at", query.to);

      const start = (query.page - 1) * query.pageSize;
      const { data, error, count } = await builder
        .order("created_at", { ascending: false })
        .range(start, start + query.pageSize - 1);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Diagnoses could not be loaded.");
      sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
    }),
  );

  router.post(
    "/",
    requireRoles("farmer"),
    validate({ body: createDiagnosisSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const actorId = req.auth.userId;
      const input = validatedBody<z.infer<typeof createDiagnosisSchema>>(res);
      const client = deps.userClient(req.auth.token);

      const { data: crop, error: cropError } = await deps.anonClient
        .from("crops")
        .select("id, name")
        .eq("id", input.cropId)
        .eq("is_active", true)
        .maybeSingle();
      if (cropError || !crop) throw new NotFoundError("The selected crop was not found.");

      for (const image of input.images) {
        if (!image.storagePath.startsWith(`${req.auth.userId}/`)) {
          throw new ForbiddenError("One or more image paths do not belong to this account.");
        }
      }

      const prepared: Array<{ mimeType: string; base64: string }> = [];
      for (const image of input.images) {
        const { data, error } = await client.storage.from("diagnosis-images").download(image.storagePath);
        if (error || !data) {
          throw new AppError(400, "UPLOAD_INVALID", "One or more uploaded images could not be read.");
        }
        prepared.push({ mimeType: image.mimeType, base64: await blobToBase64(data) });
      }

      const assessment = await deps.ai.analyzeDiagnosis({
        cropName: String(crop.name),
        symptomsText: input.symptomsText,
        images: prepared,
      });

      const { data: diagnosis, error: insertError } = await client
        .from("crop_diagnoses")
        .insert({
          farmer_id: req.auth.userId,
          farm_id: input.farmId ?? null,
          farm_crop_id: input.farmCropId ?? null,
          symptoms_text: input.symptomsText,
          ai_assessment: assessment,
          status: "completed",
          is_lab_confirmed: false,
          model_version: assessment.modelVersion,
          prompt_version: assessment.promptVersion,
        })
        .select("*")
        .single();
      if (insertError || !diagnosis) {
        throw new AppError(400, "VALIDATION_ERROR", "The diagnosis could not be saved.");
      }

      const { error: imagesError } = await client.from("diagnosis_images").insert(
        input.images.map((image) => ({
          diagnosis_id: diagnosis.id,
          storage_path: image.storagePath,
          mime_type: image.mimeType,
          size_bytes: image.sizeBytes,
          uploaded_by: actorId,
        })),
      );
      if (imagesError) {
        await client.from("crop_diagnoses").delete().eq("id", diagnosis.id);
        throw new AppError(400, "VALIDATION_ERROR", "Diagnosis images could not be saved.");
      }

      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "diagnosis.create",
        entityType: "crop_diagnoses",
        entityId: diagnosis.id,
        metadata: { cropId: input.cropId, imageCount: input.images.length },
      });
      sendSuccess(res, diagnosis, 201);
    }),
  );

  router.get(
    "/:id",
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const client = deps.userClient(req.auth.token);
      const { data, error } = await client
        .from("crop_diagnoses")
        .select("*, diagnosis_images(*), expert_cases(*, expert_profiles(specialization, availability_status))")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) throw new NotFoundError("Diagnosis not found.");
      sendSuccess(res, data);
    }),
  );

  router.post(
    "/:id/request-expert",
    requireRoles("farmer"),
    validate({ params: idParams, body: requestExpertSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const input = validatedBody<z.infer<typeof requestExpertSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("crop_diagnoses")
        .update({ status: "escalated", expert_conclusion: input.notes ?? null })
        .eq("id", id)
        .eq("farmer_id", req.auth.userId)
        .select("id, status")
        .maybeSingle();
      if (error || !data) throw new NotFoundError("Diagnosis not found or not owned by this account.");
      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "diagnosis.expert_request",
        entityType: "crop_diagnoses",
        entityId: id,
      });
      sendSuccess(res, data);
    }),
  );

  return router;
}

export function createExpertsRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get(
    "/cases",
    requireRoles("expert", "government_admin"),
    validate({ query: paginationQuerySchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
      const start = (query.page - 1) * query.pageSize;
      const { data, error, count } = await deps
        .userClient(req.auth.token)
        .from("expert_cases")
        .select(
          "id, diagnosis_id, status, assigned_at, resolved_at, crop_diagnoses(symptoms_text, ai_assessment, status, is_lab_confirmed)",
          { count: "exact" },
        )
        .order("assigned_at", { ascending: false })
        .range(start, start + query.pageSize - 1);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Expert cases could not be loaded.");
      sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
    }),
  );

  router.post(
    "/cases",
    requireRoles("government_admin"),
    validate({ body: assignSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const input = validatedBody<z.infer<typeof assignSchema>>(res);
      const { data: expert, error: expertError } = await deps.anonClient
        .from("expert_profiles")
        .select("id, profile_id")
        .eq("id", input.expertProfileId)
        .eq("is_approved", true)
        .maybeSingle();
      if (expertError || !expert) throw new NotFoundError("An approved expert was not found.");

      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("expert_cases")
        .insert({
          diagnosis_id: input.diagnosisId,
          expert_id: expert.id,
          assigned_by: req.auth.userId,
          status: "assigned",
          expert_notes: input.notes ?? null,
        })
        .select("*")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "The case could not be assigned.");
      sendSuccess(res, data, 201);
    }),
  );

  router.patch(
    "/cases/:id",
    requireRoles("expert"),
    validate({ params: idParams, body: z.object({ expertNotes: z.string().min(1).max(4000), resolution: z.string().max(4000).optional() }).strict() }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const body = validatedBody<{ expertNotes: string; resolution?: string }>(res);
      const { data: expert } = await deps.userClient(req.auth.token)
        .from("expert_profiles")
        .select("id")
        .eq("profile_id", req.auth.userId)
        .eq("is_approved", true)
        .maybeSingle();
      if (!expert) throw new ForbiddenError("Only approved experts may review assigned cases.");

      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("expert_cases")
        .update({
          expert_notes: body.expertNotes,
          resolution: body.resolution ?? null,
          status: body.resolution ? "resolved" : "in_progress",
          resolved_at: body.resolution ? new Date().toISOString() : null,
        })
        .eq("id", id)
        .eq("expert_id", expert.id)
        .select("*")
        .maybeSingle();
      if (error || !data) throw new NotFoundError("Assigned case not found.");
      sendSuccess(res, data);
    }),
  );

  return router;
}
