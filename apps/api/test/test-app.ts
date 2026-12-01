import type { SupabaseClient } from "@supabase/supabase-js";
import { createApp, type AppDeps } from "../src/app.js";
import type { AppConfig } from "../src/config/env.js";
import type { Role } from "../src/config/constants.js";
import type { AppLogger } from "../src/lib/logger.js";
import { FakeSupabase } from "./fake-supabase.ts";
import { fakeAi } from "./fake-ai.ts";

const silentLogger: AppLogger = {
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
  debug: () => undefined,
};

const config: AppConfig = {
  nodeEnv: "test",
  port: 4000,
  logLevel: "silent",
  frontendUrl: "http://localhost:3000",
  supabaseUrl: "https://example.supabase.co",
  supabaseAnonKey: "test-anon-key",
  supabaseServiceRoleKey: "test-service-role-key",
  geminiApiKey: "test-gemini-key",
  geminiModel: "test-gemini-model",
  googleMapsServerKey: "",
  googleMapsBrowserKey: "",
  whatsappAccessToken: "",
  whatsappPhoneNumberId: "",
  whatsappBusinessAccountId: "",
  whatsappWebhookVerifyToken: "",
  whatsappAppSecret: "",
  whatsappApiVersion: "v23.0",
  rateLimitWindowMs: 900000,
  rateLimitMax: 1000,
  integrations: { gemini: false, googleMaps: false, whatsapp: false },
};

export function makeTestApp() {
  const fake = new FakeSupabase();
  const deps: AppDeps = {
    config,
    anonClient: fake as unknown as SupabaseClient,
    adminClient: fake as unknown as SupabaseClient,
    userClient: (token: string) => fake.withToken(token) as unknown as SupabaseClient,
    verifyToken: async (token) => {
      const id = fake.sessions.get(token);
      if (!id) return null;
      const profile = (fake.db.profiles ?? []).find((row) => row.id === id);
      return {
        userId: id,
        role: String(profile?.role ?? "farmer") as Role,
        token,
        email: String(profile?.email ?? ""),
      };
    },
    ai: fakeAi,
    logger: silentLogger,
    audit: async () => undefined,
  };

  return {
    app: createApp(deps),
    fake,
    setRole(userId: string, role: Role) {
      const profile = (fake.db.profiles ?? []).find((row) => row.id === userId);
      if (profile) profile.role = role;
    },
  };
}
