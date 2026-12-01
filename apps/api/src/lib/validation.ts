import { z } from "zod";
import { ValidationError } from "./errors.js";

export const uuidSchema = z.string().uuid();

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const fileMetadataSchema = z.object({
  bucket: z.enum([
    "avatars",
    "farm-photos",
    "diagnosis-images",
    "product-photos",
    "facility-photos",
    "verification-documents",
  ]),
  fileName: z.string().min(1).max(180).regex(/^[A-Za-z0-9._-]+$/),
  mimeType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]),
  sizeBytes: z.coerce.number().int().positive().max(10485760),
});

export function parseOrThrow<T extends z.ZodTypeAny>(schema: T, value: unknown): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError("The request contains invalid fields.", result.error.flatten());
  }
  return result.data;
}
