import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { BUCKETS, type Role } from "../../config/constants.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError, UploadError } from "../../lib/errors.js";
import { sendSuccess } from "../../lib/response.js";
import { fileMetadataSchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validate, validatedBody } from "../../middleware/validate.js";

const allowedRoles: Record<string, Role[]> = {
  [BUCKETS.avatars]: ["farmer", "buyer", "expert", "logistics_provider", "storage_manager", "government_admin"],
  [BUCKETS.farmPhotos]: ["farmer"],
  [BUCKETS.diagnosisImages]: ["farmer"],
  [BUCKETS.productPhotos]: ["farmer"],
  [BUCKETS.facilityPhotos]: ["storage_manager"],
  [BUCKETS.documents]: ["farmer", "buyer", "expert", "logistics_provider", "storage_manager", "government_admin"],
};

const readSchema = z
  .object({ bucket: z.enum(["avatars", "farm-photos", "diagnosis-images", "product-photos", "facility-photos", "verification-documents"]), path: z.string().min(1).max(300) })
  .strict();

const uploadSchema = z.object({ bucket: z.enum(Object.values(BUCKETS) as [string, ...string[]]) }).strict();

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10485760, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ];
    callback(null, allowed.includes(file.mimetype));
  },
});

export function createUploadsRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.post(
    "/",
    uploadMiddleware.single("file"),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      if (!req.file) throw new UploadError("Choose a file to upload.");
      const input = uploadSchema.safeParse(req.body);
      if (!input.success) throw new UploadError("Select a valid storage bucket.");
      if (!allowedRoles[input.data.bucket]?.includes(req.auth.role)) {
        throw new ForbiddenError("Your role cannot upload to this bucket.");
      }
      if (input.data.bucket !== BUCKETS.documents && !["image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
        throw new UploadError("The file must be a JPEG, PNG or WebP image.");
      }

      const safeName = req.file.originalname.replace(/[^A-Za-z0-9._-]/g, "_").slice(-120);
      const path = `${req.auth.userId}/${Date.now()}-${safeName}`;
      const { error } = await deps
        .userClient(req.auth.token)
        .storage.from(input.data.bucket)
        .upload(path, req.file.buffer, { contentType: req.file.mimetype, upsert: true });
      if (error) throw new UploadError("The file could not be stored.");

      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "storage.upload",
        entityType: "storage.objects",
        entityId: path,
        metadata: { bucket: input.data.bucket, mimeType: req.file.mimetype, sizeBytes: req.file.size },
      });
      sendSuccess(
        res,
        { bucket: input.data.bucket, path, mimeType: req.file.mimetype, sizeBytes: req.file.size },
        201,
      );
    }),
  );

  router.post(
    "/signed-url",
    validate({ body: fileMetadataSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const input = validatedBody<z.infer<typeof fileMetadataSchema>>(res);

      if (!allowedRoles[input.bucket]?.includes(req.auth.role)) {
        throw new ForbiddenError("Your role cannot upload to this bucket.");
      }
      if (input.bucket === BUCKETS.documents) {
        if (!["application/pdf", "image/jpeg", "image/png"].includes(input.mimeType)) {
          throw new UploadError("Verification documents must be PDF, JPEG or PNG.");
        }
      } else if (!["image/jpeg", "image/png", "image/webp"].includes(input.mimeType)) {
        throw new UploadError("The file must be a JPEG, PNG or WebP image.");
      }
      if (input.sizeBytes > 10 * 1024 * 1024) {
        throw new UploadError("Files must be 10 MB or smaller.");
      }

      const path = `${req.auth.userId}/${input.fileName}`;
      const { data, error } = await deps
        .userClient(req.auth.token)
        .storage.from(input.bucket)
        .createSignedUploadUrl(path);

      if (error || !data) throw new UploadError("A signed upload URL could not be created.");
      await deps.audit({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: "storage.upload_url",
        entityType: "storage.objects",
        entityId: path,
        metadata: { bucket: input.bucket, mimeType: input.mimeType, sizeBytes: input.sizeBytes },
      });

      sendSuccess(res, { bucket: input.bucket, path, token: data.token, signedUrl: data.signedUrl, expiresIn: 120 });
    }),
  );

  router.post(
    "/signed-url-read",
    validate({ body: readSchema }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { bucket, path } = validatedBody<z.infer<typeof readSchema>>(res);
      const ownerSegment = path.split("/")[0];
      const isOwner = ownerSegment === req.auth.userId;
      if (!isOwner && !(bucket === BUCKETS.documents && req.auth.role === "government_admin")) {
        throw new ForbiddenError("You cannot access this file.");
      }

      const { data, error } = await deps
        .userClient(req.auth.token)
        .storage.from(bucket)
        .createSignedUrl(path, 120);
      if (error || !data) throw new AppError(404, "NOT_FOUND", "File not found.");

      if (!isOwner) {
        await deps.audit({
          actorId: req.auth.userId,
          actorRole: req.auth.role,
          action: "storage.document_view",
          entityType: "storage.objects",
          entityId: path,
        });
      }
      sendSuccess(res, { signedUrl: data.signedUrl, expiresIn: 120 });
    }),
  );

  return router;
}
