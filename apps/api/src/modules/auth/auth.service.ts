import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { AppError, ConflictError, ForbiddenError, UnauthorizedError } from "../../lib/errors.js";

export const registerSchema = z
  .object({
    email: z.string().email().max(254),
    password: z.string().min(8).max(128),
    fullName: z.string().min(2).max(120),
    phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional(),
    role: z.enum(["farmer", "buyer", "expert", "logistics_provider", "storage_manager"]),
  })
  .strict();

export const loginSchema = z
  .object({ email: z.string().email(), password: z.string().min(1).max(128) })
  .strict();

export const governmentRequestSchema = z
  .object({
    fullName: z.string().min(2).max(120),
    roleTitle: z.string().min(2).max(120),
    justification: z.string().min(10).max(2000),
  })
  .strict();

export const verificationSubmitSchema = z
  .object({
    documentPaths: z.array(z.string().min(1).max(300)).max(10).default([]),
    notes: z.string().max(2000).optional(),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GovernmentRequestInput = z.infer<typeof governmentRequestSchema>;
export type VerificationSubmitInput = z.infer<typeof verificationSubmitSchema>;

interface AuthFailure {
  code?: string;
  message?: string;
}

function mapAuthError(error: unknown): AppError {
  const authError = error as AuthFailure;
  if (authError?.code === "email_exists") {
    return new ConflictError("An account with this email already exists.");
  }
  if (authError?.code === "weak_password") {
    return new AppError(400, "VALIDATION_ERROR", "Password is too weak.");
  }
  if (authError?.code === "invalid_credentials") {
    return new UnauthorizedError("Invalid email or password.");
  }
  return new AppError(400, "VALIDATION_ERROR", "The authentication request could not be completed.");
}

export async function registerUser(deps: AppDeps, input: RegisterInput) {
  const { data, error } = await deps.anonClient.auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: { full_name: input.fullName, phone: input.phone ?? "" },
      emailRedirectTo: `${deps.config.frontendUrl}/verify-email`,
    },
  });
  if (error || !data.user) throw mapAuthError(error);

  // The role is assigned server-side after validating the allow-listed value.
  // Frontend form values can never escalate to government_admin.
  const { error: roleError } = await deps.adminClient
    .from("profiles")
    .update({ role: input.role, full_name: input.fullName, phone_e164: input.phone ?? null })
    .eq("id", data.user.id);
  if (roleError) {
    throw new AppError(500, "INTERNAL_ERROR", "Profile setup could not be completed.");
  }

  await deps.audit({
    actorId: data.user.id,
    actorRole: input.role,
    action: "auth.register",
    entityType: "profiles",
    entityId: data.user.id,
  });

  return {
    userId: data.user.id,
    email: data.user.email ?? input.email,
    role: input.role,
    emailVerificationRequired: !data.session,
  };
}

export async function loginUser(deps: AppDeps, input: LoginInput) {
  const { data, error } = await deps.anonClient.auth.signInWithPassword(input);
  if (error || !data.session || !data.user) {
    throw new UnauthorizedError("Invalid email or password, or email not verified.");
  }

  const { data: profile } = await deps.adminClient
    .from("profiles")
    .select("role, is_active, verification_status")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || profile.is_active !== true) {
    throw new ForbiddenError("This account is not active.");
  }

  await deps.audit({
    actorId: data.user.id,
    actorRole: String(profile.role),
    action: "auth.login",
    entityType: "profiles",
    entityId: data.user.id,
  });

  return {
    accessToken: data.session.access_token,
    expiresAt: data.session.expires_at,
    user: {
      id: data.user.id,
      email: data.user.email,
      role: profile.role,
      verificationStatus: profile.verification_status,
    },
  };
}

export async function logoutUser(deps: AppDeps, token: string): Promise<void> {
  await deps.adminClient.auth.admin.signOut(token);
}
