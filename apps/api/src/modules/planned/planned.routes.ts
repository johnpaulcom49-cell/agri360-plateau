import { Router } from "express";
import { NotImplementedError } from "../../lib/errors.js";

/**
 * Honest placeholders for modules scheduled after the Step 3 foundation.
 * These return 501 and never pretend an integration or workflow exists.
 */
export function createPlannedRouter(moduleName: string): Router {
  const router = Router();
  router.use((_req, _res, next) => {
    next(
      new NotImplementedError(
        `${moduleName} endpoints are planned for a later release and are not implemented in this build.`,
      ),
    );
  });
  return router;
}
