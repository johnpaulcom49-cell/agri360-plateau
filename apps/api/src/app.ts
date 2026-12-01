import express, { type Express } from "express";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "./config/env.js";
import type { AiService } from "./ai/types.js";
import type { TokenVerifier } from "./auth/verify-token.js";
import type { AuditWriter } from "./lib/audit.js";
import type { AppLogger } from "./lib/logger.js";
import { sendSuccess } from "./lib/response.js";
import { asyncHandler } from "./lib/async-handler.js";
import { authenticate } from "./middleware/authenticate.js";
import { requestContext } from "./middleware/context.js";
import { createErrorHandler, notFoundHandler } from "./middleware/error-handler.js";
import { rateLimitMiddleware } from "./middleware/rate-limit.js";
import { securityMiddleware } from "./middleware/security.js";
import { createAuthRouter } from "./modules/auth/auth.routes.js";
import { createUsersRouter } from "./modules/users/users.routes.js";
import { createFarmsRouter } from "./modules/farms/farms.routes.js";
import { createCropsRouter } from "./modules/crops/crops.routes.js";
import { createHarvestsRouter } from "./modules/harvests/harvests.routes.js";
import { createUploadsRouter } from "./modules/uploads/uploads.routes.js";
import { createNotificationsRouter, createWhatsAppWebhookRouter } from "./modules/notifications/notifications.routes.js";
import { createGovernmentRouter } from "./modules/government/government.routes.js";
import { createReportsRouter } from "./modules/reports/reports.routes.js";
import { createPlannedRouter } from "./modules/planned/planned.routes.js";
import { createDiagnosesRouter, createExpertsRouter } from "./modules/diagnosis/diagnosis.routes.js";
import { createAssistantRouter } from "./modules/assistant/assistant.routes.js";
import {
  createMarketplaceEnquiriesRouter,
  createMarketplaceRouter,
  createOrdersRouter,
} from "./modules/marketplace/marketplace.routes.js";
import { createStorageRouter } from "./modules/storage/storage.routes.js";
import {
  createLogisticsRouter,
  createTransportRouter,
} from "./modules/logistics/logistics.routes.js";
import { createMapsRouter } from "./modules/maps/maps.routes.js";

export interface AppDeps {
  config: AppConfig;
  anonClient: SupabaseClient;
  adminClient: SupabaseClient;
  userClient: (token: string) => SupabaseClient;
  verifyToken: TokenVerifier;
  ai: AiService;
  logger: AppLogger;
  audit: AuditWriter;
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use(requestContext);
  app.use(securityMiddleware(deps.config));
  app.use(rateLimitMiddleware(deps.config));

  app.get("/health", (_req, res) => {
    sendSuccess(res, {
      status: "ok",
      integrationsConfigured: deps.config.integrations,
      note: "Flags indicate credentials are present, not that integrations were tested.",
    });
  });

  app.get("/ready", asyncHandler(async (_req, res) => {
    const { error } = await deps.adminClient
      .from("profiles")
      .select("id", { head: true, count: "exact" })
      .limit(1);
    if (error) {
      sendSuccess(res, {
        status: "not_ready",
        database: "unavailable",
      }, 503);
      return;
    }
    sendSuccess(res, {
      status: "ready",
      database: "connected",
    });
  }));

  const base = "/api/v1";
  app.use(`${base}/auth`, createAuthRouter(deps));
  app.use(`${base}/users`, createUsersRouter(deps));
  app.use(`${base}/farms`, createFarmsRouter(deps));
  app.use(`${base}/crops`, createCropsRouter(deps));
  app.use(`${base}/harvests`, createHarvestsRouter(deps));
  app.use(`${base}/uploads`, createUploadsRouter(deps));
  app.use(`${base}/notifications`, createWhatsAppWebhookRouter(deps));
  app.use(`${base}/notifications`, createNotificationsRouter(deps));
  app.use(`${base}/government`, createGovernmentRouter(deps));
  app.use(`${base}/reports`, createReportsRouter(deps));

  app.use(`${base}/diagnoses`, createDiagnosesRouter(deps));
  app.use(`${base}/expert`, createExpertsRouter(deps));
  app.use(`${base}/products`, createMarketplaceRouter(deps));
  app.use(`${base}/enquiries`, createMarketplaceEnquiriesRouter(deps));
  app.use(`${base}/orders`, createOrdersRouter(deps));
  app.use(`${base}/storage`, createStorageRouter(deps));
  app.use(`${base}/logistics`, createLogisticsRouter(deps));
  app.use(`${base}/transport-requests`, createTransportRouter(deps));
  app.use(`${base}/maps`, createMapsRouter(deps));
  app.use(`${base}/ai`, createAssistantRouter(deps));
  app.use(`${base}/announcements`, authenticate(deps.verifyToken), createPlannedRouter("announcements"));

  app.use(notFoundHandler);
  app.use(createErrorHandler(deps.logger));
  return app;
}
