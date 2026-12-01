import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AppConfig } from "../config/env.js";

const noPersistence = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

export function createAnonClient(config: AppConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, noPersistence);
}

export function createAdminClient(config: AppConfig): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseServiceRoleKey, noPersistence);
}

/**
 * User-scoped client: every query runs with the caller's JWT so Postgres RLS
 * remains the final authorisation barrier.
 */
export function createUserClient(config: AppConfig, token: string): SupabaseClient {
  return createClient(config.supabaseUrl, config.supabaseAnonKey, {
    ...noPersistence,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}
