import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, UnauthorizedError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/response.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validate } from "../../middleware/validate.js";

const idParams = z.object({ id: z.string().uuid() });

export function createUsersRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get(
    "/experts",
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("expert_profiles")
        .select("id, profile_id, specialization, years_experience, service_lgas, availability_status")
        .eq("is_approved", true)
        .order("specialization", { ascending: true });
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Expert directory could not be loaded.");
      sendSuccess(res, data ?? []);
    }),
  );

  router.get(
    "/:id",
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new UnauthorizedError();
      const { id } = req.params as z.infer<typeof idParams>;
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("public_profile_directory")
        .select("id, full_name, role, verification_status, state, lga")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "User not found.");
      sendSuccess(res, data);
    }),
  );

  return router;
}
