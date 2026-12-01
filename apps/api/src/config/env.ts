import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const placeholderPattern = /YOUR_|placeholder|example\.com/i;

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),
  SUPABASE_URL: z.string().url(),
  SUPABASE_ANON_KEY: z.string().min(10),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(10),
  DATABASE_URL: z.string().min(10).optional(),
  GEMINI_API_KEY: z.string().optional().default(""),
  GEMINI_MODEL: z.string().min(1).default("gemini-2.5-flash"),
  GOOGLE_MAPS_SERVER_KEY: z.string().optional().default(""),
  GOOGLE_MAPS_BROWSER_KEY: z.string().optional().default(""),
  WHATSAPP_ACCESS_TOKEN: z.string().optional().default(""),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional().default(""),
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().optional().default(""),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().optional().default(""),
  WHATSAPP_APP_SECRET: z.string().optional().default(""),
  WHATSAPP_API_VERSION: z.string().min(1).default("v23.0"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
});

export type Env = z.infer<typeof envSchema>;

export interface AppConfig {
  nodeEnv: Env["NODE_ENV"];
  port: number;
  logLevel: Env["LOG_LEVEL"];
  frontendUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseServiceRoleKey: string;
  databaseUrl?: string;
  geminiApiKey: string;
  geminiModel: string;
  googleMapsServerKey: string;
  googleMapsBrowserKey: string;
  whatsappAccessToken: string;
  whatsappPhoneNumberId: string;
  whatsappBusinessAccountId: string;
  whatsappWebhookVerifyToken: string;
  whatsappAppSecret: string;
  whatsappApiVersion: string;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  integrations: {
    gemini: boolean;
    googleMaps: boolean;
    whatsapp: boolean;
  };
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid environment configuration: ${detail}`);
  }
  return parsed.data;
}

export function toAppConfig(env: Env): AppConfig {
  const credentialsArePlaceholders =
    placeholderPattern.test(env.SUPABASE_URL) ||
    placeholderPattern.test(env.SUPABASE_ANON_KEY) ||
    placeholderPattern.test(env.SUPABASE_SERVICE_ROLE_KEY);

  if (env.NODE_ENV === "production" && credentialsArePlaceholders) {
    throw new Error(
      "Production must use real Supabase credentials. Placeholders are not allowed.",
    );
  }

  return {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    frontendUrl: env.FRONTEND_URL,
    supabaseUrl: env.SUPABASE_URL,
    supabaseAnonKey: env.SUPABASE_ANON_KEY,
    supabaseServiceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY,
    databaseUrl: env.DATABASE_URL,
    geminiApiKey: env.GEMINI_API_KEY,
    geminiModel: env.GEMINI_MODEL,
    googleMapsServerKey: env.GOOGLE_MAPS_SERVER_KEY,
    googleMapsBrowserKey: env.GOOGLE_MAPS_BROWSER_KEY,
    whatsappAccessToken: env.WHATSAPP_ACCESS_TOKEN,
    whatsappPhoneNumberId: env.WHATSAPP_PHONE_NUMBER_ID,
    whatsappBusinessAccountId: env.WHATSAPP_BUSINESS_ACCOUNT_ID,
    whatsappWebhookVerifyToken: env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
    whatsappAppSecret: env.WHATSAPP_APP_SECRET,
    whatsappApiVersion: env.WHATSAPP_API_VERSION,
    rateLimitWindowMs: env.RATE_LIMIT_WINDOW_MS,
    rateLimitMax: env.RATE_LIMIT_MAX,
    integrations: {
      gemini: env.GEMINI_API_KEY.length > 0,
      googleMaps: env.GOOGLE_MAPS_SERVER_KEY.length > 0,
      whatsapp:
        env.WHATSAPP_ACCESS_TOKEN.length > 0 &&
        env.WHATSAPP_PHONE_NUMBER_ID.length > 0,
    },
  };
}
