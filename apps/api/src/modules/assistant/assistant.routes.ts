import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { paginationMeta, sendSuccess } from "../../lib/response.js";
import { paginationQuerySchema, uuidSchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const idParams = z.object({ id: uuidSchema });
const conversationSchema = z.object({
  title: z.string().min(1).max(200).default("New conversation"),
  contextType: z.enum(["general", "crop", "diagnosis", "harvest", "marketplace"]).default("general"),
}).strict();
const chatSchema = z.object({
  question: z.string().min(3).max(4000),
}).strict();

export function createAssistantRouter(_deps: AppDeps): Router {
  const deps = _deps;
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get("/conversations", validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await deps.userClient(req.auth.token).from("ai_conversations").select("*", { count: "exact" }).eq("user_id", req.auth.userId).eq("status", "active").order("updated_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Conversations could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.post("/conversations", validate({ body: conversationSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof conversationSchema>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("ai_conversations").insert({
      user_id: req.auth.userId,
      title: input.title,
      context_type: input.contextType,
      status: "active",
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Conversation could not be created.");
    sendSuccess(res, data, 201);
  }));

  router.get("/conversations/:id/messages", validate({ params: idParams }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const { data: conversation, error: conversationError } = await deps.userClient(req.auth.token).from("ai_conversations").select("id,title,context_type,status").eq("id", id).eq("user_id", req.auth.userId).maybeSingle();
    if (conversationError || !conversation) throw new NotFoundError("Conversation not found.");
    const { data, error } = await deps.userClient(req.auth.token).from("ai_messages").select("*").eq("conversation_id", id).order("created_at", { ascending: true });
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Messages could not be loaded.");
    sendSuccess(res, { conversation, messages: data ?? [] });
  }));

  router.patch("/conversations/:id", validate({ params: idParams, body: z.object({ title: z.string().min(1).max(200).optional(), status: z.enum(["active", "archived"]).optional() }).strict() }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<{ title?: string; status?: "active" | "archived" }>(res);
    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.status !== undefined) patch.status = input.status;
    const { data, error } = await deps.userClient(req.auth.token).from("ai_conversations").update(patch).eq("id", id).eq("user_id", req.auth.userId).select("*").maybeSingle();
    if (error || !data) throw new NotFoundError("Conversation not found or not owned by this account.");
    sendSuccess(res, data);
  }));

  router.delete("/conversations/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("ai_conversations").delete().eq("id", id).eq("user_id", req.auth.userId).select("id").maybeSingle();
    if (error || !data) throw new NotFoundError("Conversation not found or not owned by this account.");
    sendSuccess(res, { id, deleted: true });
  }));

  router.post("/conversations/:id/messages", validate({ params: idParams, body: chatSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<z.infer<typeof chatSchema>>(res);
    const client = deps.userClient(req.auth.token);
    const { data: conversation, error: conversationError } = await client.from("ai_conversations").select("id,context_type").eq("id", id).eq("user_id", req.auth.userId).eq("status", "active").maybeSingle();
    if (conversationError || !conversation) throw new NotFoundError("Active conversation not found.");
    const { data: existing } = await client.from("ai_messages").select("role,content").eq("conversation_id", id).order("created_at", { ascending: true }).limit(24);
    await client.from("ai_messages").insert({
      conversation_id: id,
      role: "user",
      content: input.question,
    });
    const reply = await deps.ai.chat({
      contextType: String(conversation.context_type),
      question: input.question,
      history: (existing ?? []).filter((message) => message.role === "user" || message.role === "assistant").map((message) => ({
        role: message.role as "user" | "assistant",
        content: String(message.content),
      })),
    });
    const { data: assistantMessage, error: messageError } = await client.from("ai_messages").insert({
      conversation_id: id,
      role: "assistant",
      content: reply.content,
      model_version: reply.modelVersion,
      prompt_version: reply.promptVersion,
      sources: [],
      safety_flags: reply.safetyFlags,
    }).select("*").single();
    if (messageError || !assistantMessage) throw new AppError(500, "INTERNAL_ERROR", "The AI response could not be saved.");
    await client.from("ai_conversations").update({ updated_at: new Date().toISOString() }).eq("id", id).eq("user_id", req.auth.userId);
    sendSuccess(res, assistantMessage, 201);
  }));
  return router;
}
