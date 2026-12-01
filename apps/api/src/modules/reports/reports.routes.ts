import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { toCsv } from "../../lib/csv.js";
import { AppError, ForbiddenError } from "../../lib/errors.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";

const datasets: Record<string, { table: string; columns: string; dateColumn?: string; lgaColumn?: string }> = {
  farms: { table: "farms", columns: "id, name, lga, state, size_hectares, status, created_at", dateColumn: "created_at", lgaColumn: "lga" },
  harvests: { table: "harvests", columns: "id, harvest_date, quantity, unit, observed_condition, created_at", dateColumn: "harvest_date" },
  diagnoses: { table: "crop_diagnoses", columns: "id, status, is_lab_confirmed, created_at", dateColumn: "created_at" },
  storage: { table: "storage_facilities", columns: "id, name, lga, capacity_total, capacity_unit, verification_status, status", lgaColumn: "lga" },
  marketplace: { table: "marketplace_products", columns: "id, title, status, quantity_available, price_amount, currency, location_lga, created_at", dateColumn: "created_at", lgaColumn: "location_lga" },
  activity: { table: "platform_activity_logs", columns: "id, actor_role, action, entity_type, entity_id, created_at", dateColumn: "created_at" },
};

const fileSchema = z.object({
  file: z.string().regex(/^(farms|harvests|diagnoses|storage|marketplace|activity)\.csv$/),
});

const querySchema = z.object({
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  lga: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(1000).default(1000),
});

export function createReportsRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken), requireRoles("government_admin"));

  router.get(
    "/:file",
    validate({ params: fileSchema, query: querySchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const datasetName = String(req.params.file ?? "").replace(/\.csv$/, "");
      const dataset = datasets[datasetName];
      if (!dataset) throw new AppError(404, "NOT_FOUND", "Unknown report dataset.");

      const rawQuery = req.query as Record<string, unknown>;
      const limit = Math.min(1000, Number(rawQuery.limit ?? 1000));
      let builder = deps.userClient(req.auth.token).from(dataset.table).select(dataset.columns);

      if (dataset.dateColumn && typeof rawQuery.from === "string") {
        builder = builder.gte(dataset.dateColumn, rawQuery.from);
      }
      if (dataset.dateColumn && typeof rawQuery.to === "string") {
        builder = builder.lte(dataset.dateColumn, rawQuery.to);
      }
      if (dataset.lgaColumn && typeof rawQuery.lga === "string") {
        builder = builder.eq(dataset.lgaColumn, rawQuery.lga);
      }

      const { data, error } = await builder.limit(limit);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Report could not be generated.");

      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "report.export",
        entityType: dataset.table,
        metadata: { dataset: datasetName, rows: data?.length ?? 0, filters: rawQuery },
      });

      res.status(200);
      res.setHeader("content-type", "text/csv; charset=utf-8");
      res.setHeader("content-disposition", `attachment; filename="agri360-${datasetName}.csv"`);
      res.send(toCsv((data ?? []) as unknown as Array<Record<string, unknown>>));
    }),
  );

  return router;
}
