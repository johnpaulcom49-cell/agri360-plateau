import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { AppError, NotFoundError, ValidationError } from "../lib/errors.js";
import type { AppLogger } from "../lib/logger.js";
import { sendError } from "../lib/response.js";

interface DatabaseLikeError {
  code?: string;
  message?: string;
}

export function createErrorHandler(logger: AppLogger): ErrorRequestHandler {
  return (err: unknown, req, res, _next) => {
    if (err instanceof AppError) {
      sendError(res, err, req.requestId);
      return;
    }

    if (err instanceof ZodError) {
      sendError(res, new ValidationError("The request is invalid.", err.flatten()), req.requestId);
      return;
    }

    if (err instanceof SyntaxError && "body" in err) {
      sendError(res, new ValidationError("Request body must be valid JSON."), req.requestId);
      return;
    }

    const dbError = err as DatabaseLikeError;
    if (typeof dbError?.code === "string") {
      if (dbError.code === "23505") {
        sendError(res, new AppError(409, "CONFLICT", "A record with these details already exists."), req.requestId);
        return;
      }
      if (dbError.code === "23503" || dbError.code === "42501") {
        sendError(res, new AppError(403, "FORBIDDEN", "The related record was not found or is not accessible."), req.requestId);
        return;
      }
    }

    logger.error("unhandled_error", {
      requestId: req.requestId,
      name: err instanceof Error ? err.name : "UnknownError",
    });
    sendError(
      res,
      new AppError(500, "INTERNAL_ERROR", "An unexpected error occurred. Please try again."),
      req.requestId,
    );
  };
}

export const notFoundHandler: RequestHandler = (req, res) => {
  sendError(res, new NotFoundError(`No route matches ${req.method} ${req.path}.`), req.requestId);
};
