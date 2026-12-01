import type { RequestHandler, Response } from "express";
import type { z } from "zod";
import { parseOrThrow } from "../lib/validation.js";

interface ValidationSchemas {
  body?: z.ZodTypeAny;
  query?: z.ZodTypeAny;
  params?: z.ZodTypeAny;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req, res, next) => {
    try {
      const validated: Record<string, unknown> = {};
      if (schemas.body) validated.body = parseOrThrow(schemas.body, req.body);
      if (schemas.query) validated.query = parseOrThrow(schemas.query, req.query);
      if (schemas.params) validated.params = parseOrThrow(schemas.params, req.params);
      res.locals.validated = validated;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function validatedBody<T>(res: Response): T {
  return (res.locals.validated as { body?: T } | undefined)?.body as T;
}

export function validatedQuery<T>(res: Response): T {
  return (res.locals.validated as { query?: T } | undefined)?.query as T;
}

export function validatedParams<T>(res: Response): T {
  return (res.locals.validated as { params?: T } | undefined)?.params as T;
}
