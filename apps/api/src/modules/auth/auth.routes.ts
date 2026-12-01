import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { rolePermissions } from "../../auth/permissions.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, UnauthorizedError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/response.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody } from "../../middleware/validate.js";
import {
  governmentRequestSchema,
  loginUser,
  loginSchema,
  registerUser,
  registerSchema,
  verificationSubmitSchema,
} from "./auth.service.js";

const profileUpdateSchema = z
  .object({
    fullName: z.string().min(2).max(120).optional(),
    phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/).optional(),
    state: z.string().max(80).optional(),
    lga: z.string().max(80).optional(),
    avatarPath: z.string().max(300).optional(),
    onboardingCompleted: z.boolean().optional(),
  })
  .strict();

const verifyEmailSchema = z
  .object({
    tokenHash: z.string().min(10).optional(),
    accessToken: z.string().min(10).optional(),
    type: z.enum(["signup", "email", "email_change", "recovery"]).optional(),
  })
  .strict()
  .refine((value) => Boolean(value.tokenHash) !== Boolean(value.accessToken));

const forgotSchema = z.object({ email: z.string().email() }).strict();

const resetSchema = z
  .object({
    recoveryToken: z.string().min(10).optional(),
    accessToken: z.string().min(10).optional(),
    newPassword: z.string().min(8).max(128),
  })
  .strict()
  .refine((value) => Boolean(value.recoveryToken) !== Boolean(value.accessToken));

export function createAuthRouter(deps: AppDeps): Router {
  const router = Router();

  router.post(
    "/register",
    validate({ body: registerSchema }),
    asyncHandler(async (_req, res) => {
      const input = validatedBody<z.infer<typeof registerSchema>>(res);
      sendSuccess(res, await registerUser(deps, input), 201);
    }),
  );

  router.post(
    "/login",
    validate({ body: loginSchema }),
    asyncHandler(async (_req, res) => {
      const input = validatedBody<z.infer<typeof loginSchema>>(res);
      sendSuccess(res, await loginUser(deps, input));
    }),
  );

  router.post(
    "/verify-email",
    validate({ body: verifyEmailSchema }),
    asyncHandler(async (_req, res) => {
      const { tokenHash, accessToken, type } = validatedBody<z.infer<typeof verifyEmailSchema>>(res);
      if (tokenHash) {
        const { error } = await deps.anonClient.auth.verifyOtp({ token_hash: tokenHash, type: type ?? "signup" });
        if (error) throw new AppError(400, "VALIDATION_ERROR", "The verification link is invalid or expired.");
      } else {
        const { data, error } = await deps.adminClient.auth.getUser(accessToken);
        if (error || !data.user?.email_confirmed_at) {
          throw new AppError(400, "VALIDATION_ERROR", "The verification link is invalid or expired.");
        }
      }
      sendSuccess(res, { verified: true });
    }),
  );

  router.post(
    "/forgot-password",
    validate({ body: forgotSchema }),
    asyncHandler(async (_req, res) => {
      const { email } = validatedBody<z.infer<typeof forgotSchema>>(res);
      const { error } = await deps.anonClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${deps.config.frontendUrl}/reset-password`,
      });
      if (error) {
        deps.logger.warn("password_reset_request_rejected");
      }
      sendSuccess(res, { message: "If the account exists, a reset link has been sent." });
    }),
  );

  router.post(
    "/reset-password",
    validate({ body: resetSchema }),
    asyncHandler(async (_req, res) => {
      const { recoveryToken, accessToken, newPassword } = validatedBody<z.infer<typeof resetSchema>>(res);
      const { data, error } = recoveryToken
        ? await deps.anonClient.auth.verifyOtp({ token_hash: recoveryToken, type: "recovery" })
        : await deps.adminClient.auth.getUser(accessToken);
      if (error || !data.user) {
        throw new AppError(400, "VALIDATION_ERROR", "The reset link is invalid or expired.");
      }
      const { error: updateError } = await deps.adminClient.auth.admin.updateUserById(data.user.id, {
        password: newPassword,
      });
      if (updateError) {
        throw new AppError(500, "INTERNAL_ERROR", "The password could not be updated.");
      }
      sendSuccess(res, { updated: true });
    }),
  );

  router.use(authenticate(deps.verifyToken));

  router.post(
    "/logout",
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      await deps.adminClient.auth.admin.signOut(req.auth.token);
      sendSuccess(res, { loggedOut: true });
    }),
  );

  router.get(
    "/me",
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("profiles")
        .select("id, role, full_name, email, phone_e164, state, lga, avatar_path, verification_status, onboarding_completed")
        .eq("id", req.auth.userId)
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Profile not found.");
      sendSuccess(res, data);
    }),
  );

  router.patch(
    "/me",
    validate({ body: profileUpdateSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      const input = validatedBody<z.infer<typeof profileUpdateSchema>>(res);
      const patch: Record<string, unknown> = {};
      if (input.fullName !== undefined) patch.full_name = input.fullName;
      if (input.phone !== undefined) patch.phone_e164 = input.phone;
      if (input.state !== undefined) patch.state = input.state;
      if (input.lga !== undefined) patch.lga = input.lga;
      if (input.avatarPath !== undefined) patch.avatar_path = input.avatarPath;
      if (input.onboardingCompleted !== undefined) patch.onboarding_completed = input.onboardingCompleted;

      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("profiles")
        .update(patch)
        .eq("id", req.auth.userId)
        .select("id, full_name, phone_e164, state, lga, avatar_path, onboarding_completed")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Profile could not be updated.");
      sendSuccess(res, data);
    }),
  );

  router.post(
    "/verification",
    validate({ body: verificationSubmitSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      const input = validatedBody<z.infer<typeof verificationSubmitSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("verification_requests")
        .insert({
          user_id: req.auth.userId,
          subject_type: req.auth.role === "expert" ? "expert" : req.auth.role,
          document_paths: input.documentPaths,
          status: "pending",
          justification: input.notes ?? null,
        })
        .select("id, status, subject_type, created_at")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Verification request could not be submitted.");
      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "verification.submit",
        entityType: "verification_requests",
        entityId: data.id,
      });
      sendSuccess(res, data, 201);
    }),
  );

  router.get(
    "/verification",
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("verification_requests")
        .select("id, subject_type, status, review_notes, created_at, reviewed_at")
        .eq("user_id", req.auth.userId)
        .order("created_at", { ascending: false });
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Verification requests could not be loaded.");
      sendSuccess(res, data ?? []);
    }),
  );

  router.post(
    "/government-access-request",
    requireRoles("farmer", "buyer", "expert", "logistics_provider", "storage_manager", "government_admin"),
    validate({ body: governmentRequestSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      const input = validatedBody<z.infer<typeof governmentRequestSchema>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("verification_requests")
        .insert({
          user_id: req.auth.userId,
          subject_type: "government_admin",
          status: "pending",
          submitted_email: req.auth.email ?? null,
          justification: `Requested role: ${input.roleTitle}. ${input.justification}`,
        })
        .select("id, status, subject_type, created_at")
        .single();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Request could not be submitted.");

      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "government_access.request",
        entityType: "verification_requests",
        entityId: data.id,
      });
      sendSuccess(
        res,
        { ...data, message: "Request submitted. Your role is unchanged until an authorised administrator approves it." },
        201,
      );
    }),
  );

  router.get(
    "/permissions",
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      sendSuccess(res, { role: req.auth.role, permissions: rolePermissions[req.auth.role] });
    }),
  );

  return router;
}
