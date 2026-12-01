import type { SupabaseClient } from "@supabase/supabase-js";
import { ROLES, type Role } from "../config/constants.js";
import type { AuthContext } from "../lib/errors.js";

export type TokenVerifier = (token: string) => Promise<AuthContext | null>;

/** Verifies the Supabase JWT, then reads the authoritative role from profiles. */
export function createTokenVerifier(
  anonClient: SupabaseClient,
  adminClient: SupabaseClient,
): TokenVerifier {
  return async (token) => {
    const { data, error } = await anonClient.auth.getUser(token);
    if (error || !data.user) return null;

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .select("role, is_active")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileError || !profile || profile.is_active !== true) return null;
    if (!ROLES.includes(profile.role as Role)) return null;

    return {
      userId: data.user.id,
      role: profile.role as Role,
      token,
      email: data.user.email ?? undefined,
    };
  };
}
