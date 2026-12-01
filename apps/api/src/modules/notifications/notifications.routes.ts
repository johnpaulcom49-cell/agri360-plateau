import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError } from "../../lib/errors.js";
import { paginationMeta, sendSuccess } from "../../lib/response.js";
import { paginationQuerySchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { sendWhatsAppText, verifyWhatsAppSignature } from "../../integrations/whatsapp.js";

const listQuery = paginationQuerySchema.extend({ unreadOnly: z.coerce.boolean().default(false) });
const idParams = z.object({ id: z.string().uuid() });

export function createNotificationsRouter(deps: AppDeps): Router {
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get(
    "/",
    validate({ query: listQuery }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const query = validatedQuery<z.infer<typeof listQuery>>(res);
      let builder = deps
        .userClient(req.auth.token)
        .from("notifications")
        .select("*", { count: "exact" })
        .eq("user_id", req.auth.userId);
      if (query.unreadOnly) builder = builder.is("read_at", null);

      const from = (query.page - 1) * query.pageSize;
      const { data, error, count } = await builder
        .order("created_at", { ascending: false })
        .range(from, from + query.pageSize - 1);
      if (error) throw new AppError(500, "INTERNAL_ERROR", "Notifications could not be loaded.");
      sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
    }),
  );

  router.patch(
    "/:id/read",
    validate({ params: idParams }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const { id } = validatedParams<z.infer<typeof idParams>>(res);
      const { data, error } = await deps
        .userClient(req.auth.token)
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", req.auth.userId)
        .select("id, read_at")
        .maybeSingle();
      if (error || !data) throw new AppError(404, "NOT_FOUND", "Notification not found.");
      sendSuccess(res, data);
    }),
  );

  router.patch(
    "/preferences/whatsapp",
    validate({ body: z.object({ optedIn: z.boolean() }).strict() }),
    asyncHandler(async (req, res) => {
      if (!req.auth) throw new ForbiddenError();
      const input = validatedBody<{ optedIn: boolean }>(res);
      const patch = input.optedIn
        ? { whatsapp_opted_in: true, whatsapp_opt_out_at: null }
        : { whatsapp_opted_in: false, whatsapp_opt_out_at: new Date().toISOString() };
      const { data, error } = await deps.userClient(req.auth.token)
        .from("profiles")
        .update(patch)
        .eq("id", req.auth.userId)
        .select("id, whatsapp_opted_in")
        .maybeSingle();
      if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Notification preferences could not be updated.");
      sendSuccess(res, data);
    }),
  );

  router.post(
    "/whatsapp/test",
    requireRoles("government_admin"),
    validate({ body: z.object({ phone: z.string().regex(/^\+[1-9][0-9]{7,14}$/), message: z.string().min(1).max(4096) }).strict() }),
    asyncHandler(async (req, res) => {
      const input = validatedBody<{ phone: string; message: string }>(res);
      const result = await sendWhatsAppText(deps.config, input.phone, input.message);
      if (!result.configured) {
        sendSuccess(res, {
          status: "development_fallback",
          delivered: false,
          message: "WhatsApp credentials are not configured; no message was sent.",
        });
        return;
      }
      sendSuccess(res, {
        status: "sent",
        delivered: false,
        providerMessageId: result.providerMessageId,
      });
    }),
  );

  return router;
}

export function createWhatsAppWebhookRouter(deps: AppDeps): Router {
  const router = Router();

  router.get("/whatsapp", (_req, res) => {
    const mode = _req.query["hub.mode"];
    const token = _req.query["hub.verify_token"];
    const challenge = _req.query["hub.challenge"];
    if (
      mode === "subscribe" &&
      deps.config.whatsappWebhookVerifyToken &&
      token === deps.config.whatsappWebhookVerifyToken &&
      challenge
    ) {
      res.status(200).send(String(challenge));
      return;
    }
    res.status(403).send("Forbidden");
  });

  router.post("/whatsapp", asyncHandler(async (req, res) => {
    const signature = req.header("x-hub-signature-256");
    const rawBody = String((req as typeof req & { rawBody?: string }).rawBody ?? JSON.stringify(req.body));
    if (!deps.config.whatsappAppSecret) {
      res.status(503).json({ success: false, error: { code: "WHATSAPP_ERROR", message: "WhatsApp webhook signing secret is not configured." } });
      return;
    }
    if (!verifyWhatsAppSignature(rawBody, signature, deps.config.whatsappAppSecret)) {
      res.status(403).json({ success: false, error: { code: "INVALID_SIGNATURE", message: "Webhook signature was invalid." } });
      return;
    }

    const entries = z.object({
      entry: z.array(z.object({
        changes: z.array(z.object({
          value: z.object({
            statuses: z.array(z.object({
              id: z.string().optional(),
              status: z.enum(["sent", "delivered", "read", "failed"]),
              recipient_id: z.string().optional(),
              errors: z.array(z.unknown()).optional(),
            })).optional(),
            messages: z.array(z.object({
              from: z.string().optional(),
              text: z.object({ body: z.string().optional() }).optional(),
            })).optional(),
          }).passthrough(),
        })).optional(),
      })).optional(),
    }).passthrough().safeParse(req.body);

    if (!entries.success) {
      res.status(400).json({ success: false, error: { code: "VALIDATION_ERROR", message: "Webhook payload was invalid." } });
      return;
    }
    for (const entry of entries.data.entry ?? []) {
      for (const change of entry.changes ?? []) {
        for (const status of change.value.statuses ?? []) {
          await deps.adminClient.from("whatsapp_delivery_events").insert({
            provider_message_id: status.id ?? null,
            status: status.status,
            payload: { errors: status.errors ?? [] },
          });
          if (status.id) {
            await deps.adminClient.from("notifications").update({
              status: status.status === "failed"
                ? "failed"
                : status.status === "read" || status.status === "delivered"
                  ? "delivered"
                  : "sent",
              external_ref: status.id,
              sent_at: status.status === "sent" ? new Date().toISOString() : null,
            }).eq("external_ref", status.id);
          }
        }
        for (const message of change.value.messages ?? []) {
          if (message.text?.body && /^(stop|unsubscribe|opt out)$/i.test(message.text.body.trim())) {
            await deps.adminClient.from("profiles").update({
              whatsapp_opted_in: false,
              whatsapp_opt_out_at: new Date().toISOString(),
            }).eq("phone_e164", `+${message.from}`);
          }
        }
      }
    }
    res.status(200).json({ success: true, data: { received: true } });
  }));

  return router;
}
