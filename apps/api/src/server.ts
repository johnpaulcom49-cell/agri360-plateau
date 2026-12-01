import { createApp } from "./app.js";
import { createTokenVerifier } from "./auth/verify-token.js";
import { loadEnv, toAppConfig } from "./config/env.js";
import { createAdminClient, createAnonClient, createUserClient } from "./db/supabase.js";
import { createAuditWriter } from "./lib/audit.js";
import { createLogger } from "./lib/logger.js";
import { createGeminiAiService } from "./ai/gemini.js";

const config = toAppConfig(loadEnv());
const logger = createLogger(config.logLevel);
const anonClient = createAnonClient(config);
const adminClient = createAdminClient(config);
const userClient = (token: string) => createUserClient(config, token);

const app = createApp({
  config,
  anonClient,
  adminClient,
  userClient,
  verifyToken: createTokenVerifier(anonClient, adminClient),
  ai: createGeminiAiService(config),
  logger,
  audit: createAuditWriter(adminClient, logger),
});

const server = app.listen(config.port, () => {
  logger.info("api_started", { port: config.port, environment: config.nodeEnv });
});

function shutdown(signal: string): void {
  logger.info("api_stopping", { signal });
  server.close(() => process.exit(0));
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
