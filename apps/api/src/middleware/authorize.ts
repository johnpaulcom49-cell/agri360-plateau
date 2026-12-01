import type { RequestHandler } from "express";
import type { Role } from "../config/constants.js";
import { hasPermission } from "../auth/permissions.js";
import { ForbiddenError, UnauthorizedError } from "../lib/errors.js";

export function requireRoles(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }
    if (!roles.includes(req.auth.role)) {
      next(new ForbiddenError(`This action requires: ${roles.join(" or ")}.`));
      return;
    }
    next();
  };
}

export function requirePermission(permission: string): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(new UnauthorizedError());
      return;
    }
    if (!hasPermission(req.auth.role, permission)) {
      next(new ForbiddenError("Your role does not allow this action."));
      return;
    }
    next();
  };
}
