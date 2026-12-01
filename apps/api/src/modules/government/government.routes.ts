import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError } from "../../lib/errors.js";
import { paginationMeta, sendSuccess } from "../../lib/response.js";
import { paginationQuerySchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const idParams = z.object({ id: z.string().uuid() });

const decisionSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    reason: z.string().min(3).max(2000).optional(),
  })
  .strict();

const announcementSchema = z
  .object({
    title: z.string().min(3).max(200),
    body: z.string().min(3).max(10_000),
    audienceRoles: z.array(z.enum(["farmer", "buyer", "expert", "logistics_provider", "storage_manager", "government_admin"])).default([]),
    expiresAt: z.string().datetime().optional(),
  })
  .strict();

const listQuery = paginationQuerySchema.extend({ status: z.string().max(40).optional() });
const analyticsQuery = z.object({
  from: z.string().date().optional(),
  to: z.string().date().optional(),
}).strict();

async function countRows(client: SupabaseClient, table: string): Promise<number> {
  const { count, error } = await client.from(table).select("id", { count: "exact", head: true });
  if (error) throw new AppError(500, "INTERNAL_ERROR", "Statistics could not be loaded.");
  return count ?? 0;
}

async function countFilteredRows(
  client: SupabaseClient,
  table: string,
  key: string,
  value: string,
): Promise<number> {
  const { count, error } = await client
    .from(table)
    .select("id", { count: "exact", head: true })
    .eq(key, value);
  if (error) throw new AppError(500, "INTERNAL_ERROR", "Statistics could not be loaded.");
  return count ?? 0;
}

export function createGovernmentRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken), requireRoles("government_admin"));

  router.get(
    "/overview",
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const client = deps.userClient(req.auth.token);
      const [farmers, farms, harvests, diagnoses, products, storageFacilities, pendingVerifications] =
        await Promise.all([
          countFilteredRows(client, "profiles", "role", "farmer"),
          countRows(client, "farms"),
          countRows(client, "harvests"),
          countRows(client, "crop_diagnoses"),
          countRows(client, "marketplace_products"),
          countRows(client, "storage_facilities"),
          countFilteredRows(client, "verification_requests", "status", "pending"),
        ]);

      sendSuccess(res, {
        source: "live platform records",
        counts: {
          profiles: farmers,
          farms,
          harvests,
          cropDiagnoses: diagnoses,
          marketplaceProducts: products,
          storageFacilities,
          verificationRequests: pendingVerifications,
        },
      });
    }),
  );

  router.get(
    "/analytics",
    validate({ query: analyticsQuery }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const query = validatedQuery<z.infer<typeof analyticsQuery>>(res);
      const client = deps.userClient(req.auth.token);
      const fromDate = query.from;
      const toDate = query.to;

      async function rows(table: string, columns: string, dateColumn: string) {
        let builder = client.from(table).select(columns);
        if (fromDate) builder = builder.gte(dateColumn, fromDate);
        if (toDate) builder = builder.lte(dateColumn, toDate);
        const { data, error } = await builder;
        if (error) throw new AppError(500, "INTERNAL_ERROR", "Analytics records could not be loaded.");
        return (data ?? []) as unknown as Array<Record<string, unknown>>;
      }

      const [profiles, farms, harvests, diagnoses, products, storage, transport] = await Promise.all([
        rows("profiles", "id,role,created_at,verification_status", "created_at"),
        rows("farms", "id,lga,status,created_at", "created_at"),
        rows("harvests", "id,harvest_date,quantity,unit,observed_condition", "harvest_date"),
        rows("crop_diagnoses", "id,status,is_lab_confirmed,created_at", "created_at"),
        rows("marketplace_products", "id,status,location_lga,created_at", "created_at"),
        rows("storage_facilities", "id,status,verification_status,lga,created_at", "created_at"),
        rows("transportation_requests", "id,status,created_at", "created_at"),
      ]);

      const countBy = (data: Array<Record<string, unknown>>, key: string) =>
        data.reduce<Record<string, number>>((result, row) => {
          const label = String(row[key] ?? "unknown");
          result[label] = (result[label] ?? 0) + 1;
          return result;
        }, {});

      sendSuccess(res, {
        source: "live platform records",
        dateRange: { from: fromDate ?? null, to: toDate ?? null },
        farmersOverTime: countBy(profiles.filter((row) => row.role === "farmer"), "created_at"),
        farmsByLga: countBy(farms, "lga"),
        cropDiagnoses: countBy(diagnoses, "status"),
        harvestRecords: countBy(harvests, "harvest_date"),
        harvestQuantity: harvests.reduce((sum, row) => sum + Number(row.quantity ?? 0), 0),
        marketplaceActivity: countBy(products, "status"),
        storageFacilities: countBy(storage, "verification_status"),
        transportationActivity: countBy(transport, "status"),
        incompleteRecords: {
          unconfirmedDiagnoses: diagnoses.filter((row) => row.is_lab_confirmed !== true).length,
          unverifiedStorage: storage.filter((row) => row.verification_status !== "approved").length,
        },
      });
    }),
  );

  const resources: Record<string, { table: string; columns: string }> = {
    farms: { table: "farms", columns: "id, name, lga, state, size_hectares, status, created_at" },
    harvests: { table: "harvests", columns: "id, harvest_date, quantity, unit, observed_condition, created_at" },
    diagnoses: { table: "crop_diagnoses", columns: "id, status, symptoms_text, created_at, is_lab_confirmed" },
    storage: { table: "storage_facilities", columns: "id, name, lga, capacity_total, capacity_unit, verification_status, status" },
    marketplace: { table: "marketplace_products", columns: "id, title, status, quantity_available, price_amount, currency, location_lga" },
  };

  for (const [path, resource] of Object.entries(resources)) {
    router.get(
      `/${path}`,
      validate({ query: listQuery }),
      asyncHandler(async (req, res) => {
        if (!req.auth) throw new ForbiddenError();
        const query = validatedQuery<z.infer<typeof listQuery>>(res);
        let builder = deps
          .userClient(req.auth.token)
          .from(resource.table)
          .select(resource.columns, { count: "exact" });
        if (query.status) builder = builder.eq("status", query.status);

        const from = (query.page - 1) * query.pageSize;
        const { data, error, count } = await builder
          .order("created_at", { ascending: false })
          .range(from, from + query.pageSize - 1);
        if (error) throw new AppError(500, "INTERNAL_ERROR", "Records could not be loaded.");
        sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
      }),
    );
  }

  router.get(
    "/verifications",
    validate({ query: listQuery }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const query = validatedQuery<z.infer<typeof listQuery>>(res);
      let builder = deps
        .userClient(req.auth.token)
        .from("verification_requests")
        .select("*, public_profile_directory(full_name, role)", { count: "exact" });
      if (query.status) builder = builder.eq("status", query.status);

      const from = (query.page - 1) * query.pageSize;
      const { data, error, count } = await builder
        .order("created_at", { ascending: false })
        .range(from, from + query.pageSize - 1);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Verification queue could not be loaded.");
      sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
    }),
  );

  router.post(
    "/verifications/:id/decision",
    validate({ params: idParams, body: decisionSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { decision, reason } = validatedBody<z.infer<typeof decisionSchema>>(res);

      const { data: request, error: loadError } = await deps
        .userClient(req.auth.token)
        .from("verification_requests")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (loadError || !request) throw new AppError(404, "NOT_FOUND", "Verification request not found.");

      const { data: updated, error: updateError } = await deps
        .userClient(req.auth.token)
        .from("verification_requests")
        .update({
          status: decision,
          reviewed_by: req.auth.userId,
          reviewed_at: new Date().toISOString(),
          review_notes: reason ?? null,
        })
        .eq("id", id)
        .select("id, status, subject_type, user_id")
        .maybeSingle();
      if (updateError || !updated) throw new AppError(400, "VALIDATION_ERROR", "Decision could not be saved.");

      if (decision === "approved") {
        const subject = String(request.subject_type);
        const profilePatch: Record<string, unknown> = { verification_status: "approved" };
        if (subject === "government_admin") profilePatch.role = "government_admin";

        const { error: profileError } = await deps.adminClient
          .from("profiles")
          .update(profilePatch)
          .eq("id", request.user_id);
        if (profileError) throw new AppError(500, "INTERNAL_ERROR", "User approval could not be applied.");

        if (subject === "expert") {
          const { error: expertError } = await deps.adminClient
            .from("expert_profiles")
            .update({ is_approved: true, approved_by: req.auth.userId, approved_at: new Date().toISOString() })
            .eq("profile_id", request.user_id);
          if (expertError) throw new AppError(500, "INTERNAL_ERROR", "Expert approval could not be applied.");
        }
        if (subject === "storage_manager") {
          await deps.adminClient
            .from("storage_facilities")
            .update({ verification_status: "approved", status: "active" })
            .eq("manager_id", request.user_id);
        }
        if (subject === "logistics_provider") {
          await deps.adminClient
            .from("logistics_providers")
            .update({ verification_status: "approved", status: "active" })
            .eq("profile_id", request.user_id);
        }
      }

      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: `verification.${decision}`,
        entityType: "verification_requests",
        entityId: id,
        metadata: { subjectType: request.subject_type, reason: reason ?? null },
      });
      sendSuccess(res, updated);
    }),
  );

  router.get(
    "/activity-logs",
    validate({ query: listQuery }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const query = validatedQuery<z.infer<typeof listQuery>>(res);
      const from = (query.page - 1) * query.pageSize;
      const { data, error, count } = await deps
        .userClient(req.auth.token)
        .from("platform_activity_logs")
        .select("*", { count: "exact" })
        .order("created_at", { ascending: false })
        .range(from, from + query.pageSize - 1);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Audit log could not be loaded.");
      sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
    }),
  );

  router.post(
    "/announcements",
    validate({ body: announcementSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const input = validatedBody<z.infer<typeof announcementSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("announcements")
        .insert({
          author_id: req.auth.userId,
          title: input.title,
          body: input.body,
          audience_roles: input.audienceRoles,
          status: "published",
          published_at: new Date().toISOString(),
          expires_at: input.expiresAt ?? null,
        })
        .select("*")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Announcement could not be published.");
      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "announcement.publish",
        entityType: "announcements",
        entityId: data.id,
      });
      sendSuccess(res, data, 201);
    }),
  );

  return router;
}
