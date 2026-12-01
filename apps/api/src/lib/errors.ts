import type { Role } from "../config/constants.js";

export type ErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "UPLOAD_INVALID"
  | "NOT_IMPLEMENTED"
  | "AI_NOT_CONFIGURED"
  | "AI_UNAVAILABLE"
  | "AI_ERROR"
  | "WHATSAPP_UNAVAILABLE"
  | "WHATSAPP_ERROR"
  | "MAPS_UNAVAILABLE"
  | "MAPS_ERROR"
  | "INTERNAL_ERROR";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class ValidationError extends AppError {
  constructor(message = "The request is invalid.", details?: unknown) {
    super(400, "VALIDATION_ERROR", message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication is required.") {
    super(401, "UNAUTHORIZED", message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = "You do not have permission to perform this action.") {
    super(403, "FORBIDDEN", message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "The requested resource was not found.") {
    super(404, "NOT_FOUND", message);
  }
}

export class ConflictError extends AppError {
  constructor(message = "The request conflicts with existing records.") {
    super(409, "CONFLICT", message);
  }
}

export class UploadError extends AppError {
  constructor(message = "The uploaded file is not valid.") {
    super(400, "UPLOAD_INVALID", message);
  }
}

export class NotImplementedError extends AppError {
  constructor(message = "This endpoint is planned but not implemented in this release.") {
    super(501, "NOT_IMPLEMENTED", message);
  }
}

export interface AuthContext {
  userId: string;
  role: Role;
  token: string;
  email?: string;
}
