import { loadEnv } from "../src/config/env.js";

const placeholderPattern = /YOUR_|placeholder|example\.com/i;

try {
  const env = loadEnv();
  const hasPlaceholderCredentials = [
    env.SUPABASE_URL,
    env.SUPABASE_ANON_KEY,
    env.SUPABASE_SERVICE_ROLE_KEY,
  ].some((value) => placeholderPattern.test(value));

  if (hasPlaceholderCredentials) {
    throw new Error("Supabase environment values still contain template placeholders.");
  }

  console.log("Supabase API configuration is present.");
} catch (error) {
  console.error("AGRI360 cannot start both services until its API configuration is fixed.");
  console.error(error instanceof Error ? error.message : "The API environment is invalid.");
  console.error(
    "Copy apps/api/.env.example to apps/api/.env, set SUPABASE_URL, SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY from your Supabase project, then restart with pnpm dev.",
  );
  process.exitCode = 1;
}
