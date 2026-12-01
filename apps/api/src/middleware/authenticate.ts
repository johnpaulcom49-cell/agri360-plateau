import type { RequestHandler } from "express";
import { authHeader } from "../lib/request.js";
import type { TokenVerifier } from "../auth/verify-token.js";
import { UnauthorizedError } from "../lib/errors.js";

export function authenticate(verifier: TokenVerifier): RequestHandler {
  return async (req, _res, next) => {
    const token = authHeader(req.header("authorization"));
    if (!token) {
      next(new UnauthorizedError("A bearer token is required."));
      return;
    }
    try {
      const auth = await verifier(token);
      if (!auth) {
        next(new UnauthorizedError("The session is invalid or has expired."));
        return;
      }
      req.auth = auth;
      next();
    } catch (error) {
      next(error);
    }
  };
}
