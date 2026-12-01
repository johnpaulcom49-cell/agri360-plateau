import { Router } from "express";
import { z } from "zod";
import type { AppDeps } from "../../app.js";
import { asyncHandler } from "../../lib/async-handler.js";
import { AppError, ConflictError, ForbiddenError, NotFoundError } from "../../lib/errors.js";
import { paginationMeta, sendSuccess } from "../../lib/response.js";
import { paginationQuerySchema, uuidSchema } from "../../lib/validation.js";
import { authenticate } from "../../middleware/authenticate.js";
import { requireRoles } from "../../middleware/authorize.js";
import { validate, validatedBody, validatedParams, validatedQuery } from "../../middleware/validate.js";

const idParams = z.object({ id: uuidSchema });
const listQuery = paginationQuerySchema.extend({
  categoryId: uuidSchema.optional(),
  search: z.string().max(100).optional(),
  locationLga: z.string().max(80).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
});

const productSchema = z.object({
  farmId: uuidSchema.optional(),
  harvestId: uuidSchema.optional(),
  categoryId: uuidSchema.optional(),
  title: z.string().min(3).max(200),
  description: z.string().max(4000).optional(),
  quantityAvailable: z.number().positive().max(100_000_000),
  unit: z.enum(["kg", "tonne"]),
  priceAmount: z.number().min(0).max(100_000_000),
  currency: z.literal("NGN").default("NGN"),
  locationLga: z.string().min(2).max(80),
  photoPaths: z.array(z.string().min(1).max(300)).max(8).default([]),
}).strict();
const productUpdateSchema = productSchema.extend({
  status: z.enum(["draft", "active", "paused", "sold", "out_of_stock", "rejected"]).optional(),
}).partial().strict();

const enquirySchema = z.object({
  productId: uuidSchema,
  message: z.string().min(3).max(4000),
  quantityRequested: z.number().positive().max(100_000_000).optional(),
}).strict();

const replySchema = z.object({
  responseText: z.string().min(3).max(4000),
}).strict();

const orderSchema = z.object({
  enquiryId: uuidSchema.optional(),
  items: z.array(z.object({
    productId: uuidSchema,
    quantity: z.number().positive().max(100_000_000),
  }).strict()).min(1).max(50),
  agreedTermsText: z.string().max(4000).optional(),
}).strict().superRefine((order, context) => {
  const productIds = order.items.map((item) => item.productId);
  if (new Set(productIds).size !== productIds.length) {
    context.addIssue({ code: "custom", path: ["items"], message: "Each product may appear only once in an order." });
  }
});

export function createMarketplaceRouter(_deps: AppDeps): Router {
  const deps = _deps;
  const router = Router();

  router.get("/categories", asyncHandler(async (_req, res) => {
    const { data, error } = await deps.anonClient
      .from("marketplace_categories")
      .select("id,name")
      .eq("is_active", true)
      .order("name", { ascending: true });
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Marketplace categories could not be loaded.");
    sendSuccess(res, data ?? []);
  }));

  router.get("/", validate({ query: listQuery }), asyncHandler(async (req, res) => {
    const query = validatedQuery<z.infer<typeof listQuery>>(res);
    let builder = deps.anonClient
      .from("marketplace_products")
      .select("*", { count: "exact" })
      .eq("status", "active");
    if (query.categoryId) builder = builder.eq("category_id", query.categoryId);
    if (query.locationLga) builder = builder.ilike("location_lga", `%${query.locationLga}%`);
    if (query.search) builder = builder.ilike("title", `%${query.search}%`);
    if (query.minPrice !== undefined) builder = builder.gte("price_amount", query.minPrice);
    if (query.maxPrice !== undefined) builder = builder.lte("price_amount", query.maxPrice);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await builder.order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Marketplace products could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.post("/", authenticate(deps.verifyToken), requireRoles("farmer"), validate({ body: productSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof productSchema>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("marketplace_products").insert({
      farmer_id: req.auth.userId,
      farm_id: input.farmId ?? null,
      harvest_id: input.harvestId ?? null,
      category_id: input.categoryId ?? null,
      title: input.title,
      description: input.description ?? null,
      quantity_available: input.quantityAvailable,
      unit: input.unit,
      price_amount: input.priceAmount,
      currency: input.currency,
      location_lga: input.locationLga,
      photo_paths: input.photoPaths,
      status: "draft",
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Product listing could not be created.");
    sendSuccess(res, data, 201);
  }));

  router.get("/mine", authenticate(deps.verifyToken), requireRoles("farmer"), validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await deps.userClient(req.auth.token)
      .from("marketplace_products")
      .select("*", { count: "exact" })
      .eq("farmer_id", req.auth.userId)
      .order("created_at", { ascending: false })
      .range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Your listings could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.get("/:id", validate({ params: idParams }), asyncHandler(async (req, res) => {
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const { data, error } = await deps.anonClient.from("marketplace_products").select("*").eq("id", id).maybeSingle();
    if (error || !data) throw new NotFoundError("Product listing not found.");
    sendSuccess(res, data);
  }));

  router.patch("/:id", authenticate(deps.verifyToken), requireRoles("farmer"), validate({ params: idParams, body: productUpdateSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<z.infer<typeof productUpdateSchema>>(res);
    const patch: Record<string, unknown> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.description !== undefined) patch.description = input.description;
    if (input.quantityAvailable !== undefined) patch.quantity_available = input.quantityAvailable;
    if (input.unit !== undefined) patch.unit = input.unit;
    if (input.priceAmount !== undefined) patch.price_amount = input.priceAmount;
    if (input.locationLga !== undefined) patch.location_lga = input.locationLga;
    if (input.categoryId !== undefined) patch.category_id = input.categoryId;
    if (input.photoPaths !== undefined) patch.photo_paths = input.photoPaths;
    if (input.status !== undefined) patch.status = input.status;
    const { data, error } = await deps.userClient(req.auth.token).from("marketplace_products").update(patch).eq("id", id).eq("farmer_id", req.auth.userId).select("*").maybeSingle();
    if (error || !data) throw new NotFoundError("Listing not found or not owned by this account.");
    sendSuccess(res, data);
  }));

  router.delete("/:id", authenticate(deps.verifyToken), requireRoles("farmer"), validate({ params: idParams }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("marketplace_products").update({ status: "paused" }).eq("id", id).eq("farmer_id", req.auth.userId).select("id").maybeSingle();
    if (error || !data) throw new NotFoundError("Listing not found or not owned by this account.");
    sendSuccess(res, { id, paused: true });
  }));
  return router;
}
export function createMarketplaceEnquiriesRouter(_deps: AppDeps): Router {
  const deps = _deps;
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get("/", validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    let builder = deps.userClient(req.auth.token).from("buyer_enquiries").select("*", { count: "exact" });
    if (req.auth.role === "buyer") builder = builder.eq("buyer_id", req.auth.userId);
    if (req.auth.role === "farmer") builder = builder.eq("farmer_id", req.auth.userId);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await builder.order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Enquiries could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.post("/", requireRoles("buyer"), validate({ body: enquirySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof enquirySchema>>(res);
    const { data: buyer, error: buyerError } = await deps.userClient(req.auth.token)
      .from("profiles")
      .select("verification_status")
      .eq("id", req.auth.userId)
      .maybeSingle();
    if (buyerError) throw new AppError(500, "INTERNAL_ERROR", "Buyer verification could not be checked.");
    if (buyer?.verification_status !== "approved") {
      throw new AppError(403, "FORBIDDEN", "Buyer account verification must be approved before sending enquiries.");
    }
    const { data: product, error: productError } = await deps.anonClient.from("marketplace_products").select("id,farmer_id,status").eq("id", input.productId).eq("status", "active").maybeSingle();
    if (productError || !product) throw new NotFoundError("An active product listing was not found.");
    const { data, error } = await deps.userClient(req.auth.token).from("buyer_enquiries").insert({
      product_id: input.productId,
      buyer_id: req.auth.userId,
      farmer_id: product.farmer_id,
      message: input.message,
      quantity_requested: input.quantityRequested ?? null,
      status: "open",
    }).select("*").single();
    if (error || !data) throw new AppError(400, "VALIDATION_ERROR", "Enquiry could not be submitted.");
    sendSuccess(res, data, 201);
  }));

  router.patch("/:id/reply", requireRoles("farmer"), validate({ params: idParams, body: replySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<z.infer<typeof replySchema>>(res);
    const { data, error } = await deps.userClient(req.auth.token).from("buyer_enquiries").update({
      status: "replied",
      farmer_response: input.responseText,
    }).eq("id", id).eq("farmer_id", req.auth.userId).select("*").maybeSingle();
    if (error || !data) throw new NotFoundError("Enquiry not found or not owned by this account.");
    sendSuccess(res, data);
  }));
  return router;
}
export function createOrdersRouter(_deps: AppDeps): Router {
  const deps = _deps;
  const router = Router();
  router.use(authenticate(deps.verifyToken));

  router.get("/", validate({ query: paginationQuerySchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const query = validatedQuery<z.infer<typeof paginationQuerySchema>>(res);
    let builder = deps.userClient(req.auth.token).from("orders").select("*, order_items(*)", { count: "exact" });
    if (req.auth.role === "buyer") builder = builder.eq("buyer_id", req.auth.userId);
    if (req.auth.role === "farmer") builder = builder.eq("farmer_id", req.auth.userId);
    const from = (query.page - 1) * query.pageSize;
    const { data, error, count } = await builder.order("created_at", { ascending: false }).range(from, from + query.pageSize - 1);
    if (error) throw new AppError(500, "INTERNAL_ERROR", "Orders could not be loaded.");
    sendSuccess(res, data ?? [], 200, paginationMeta(query.page, query.pageSize, count ?? 0));
  }));

  router.post("/", requireRoles("buyer"), validate({ body: orderSchema }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const input = validatedBody<z.infer<typeof orderSchema>>(res);
    const products = await Promise.all(input.items.map((item) => deps.anonClient.from("marketplace_products").select("id,farmer_id,quantity_available,unit,price_amount,status").eq("id", item.productId).eq("status", "active").maybeSingle()));
    const first = products[0]?.data;
    if (!first || products.some((result) => !result.data)) throw new NotFoundError("One or more products are unavailable.");
    if (products.some((result) => result.data?.farmer_id !== first.farmer_id)) throw new AppError(400, "VALIDATION_ERROR", "An order can contain products from only one farmer.");
    if (input.items.some((item) => {
      const product = products.find((result) => result.data?.id === item.productId)?.data;
      return !product || item.quantity > Number(product.quantity_available);
    })) {
      throw new AppError(400, "VALIDATION_ERROR", "An order quantity cannot exceed the listed product quantity.");
    }
    if (input.enquiryId) {
      const { data: enquiry, error: enquiryError } = await deps.userClient(req.auth.token)
        .from("buyer_enquiries")
        .select("id,product_id,buyer_id,farmer_id")
        .eq("id", input.enquiryId)
        .eq("buyer_id", req.auth.userId)
        .eq("farmer_id", first.farmer_id)
        .maybeSingle();
      if (enquiryError) throw new AppError(500, "INTERNAL_ERROR", "The enquiry could not be checked.");
      if (!enquiry || !input.items.some((item) => item.productId === enquiry.product_id)) {
        throw new AppError(400, "VALIDATION_ERROR", "The enquiry must belong to this buyer, farmer and order.");
      }
    }

    const { data: order, error: orderError } = await deps.userClient(req.auth.token).from("orders").insert({
      buyer_id: req.auth.userId,
      farmer_id: first.farmer_id,
      enquiry_id: input.enquiryId ?? null,
      status: "pending",
      currency: "NGN",
      agreed_terms_text: input.agreedTermsText ?? null,
    }).select("*").single();
    if (orderError || !order) throw new AppError(400, "VALIDATION_ERROR", "Order could not be created.");
    const itemRows = input.items.map((item) => {
      const product = products.find((result) => result.data?.id === item.productId)?.data;
      return {
        order_id: order.id,
        product_id: item.productId,
        quantity: item.quantity,
        unit: product?.unit,
      };
    });
    const { error: itemsError } = await deps.userClient(req.auth.token).from("order_items").insert(itemRows);
    if (itemsError) {
      const { error: cleanupError } = await deps.adminClient.from("orders").delete().eq("id", order.id);
      if (cleanupError) {
        deps.logger.error("marketplace_order_compensation_failed", { orderId: order.id });
        throw new AppError(500, "INTERNAL_ERROR", "The order could not be completed. Contact the platform operator.");
      }
      throw new AppError(400, "VALIDATION_ERROR", "Order items could not be saved.");
    }
    sendSuccess(res, order, 201);
  }));

  router.patch("/:id/status", validate({ params: idParams, body: z.object({
    status: z.enum(["pending", "negotiating", "confirmed", "in_transit", "delivered", "cancelled", "disputed"]),
  }).strict() }), asyncHandler(async (req, res) => {
    if (!req.auth) throw new ForbiddenError();
    const { id } = validatedParams<z.infer<typeof idParams>>(res);
    const input = validatedBody<{ status: string }>(res);
    const { data: current, error: currentError } = await deps.userClient(req.auth.token)
      .from("orders")
      .select("buyer_id,farmer_id,status")
      .eq("id", id)
      .maybeSingle();
    if (currentError) throw new AppError(500, "INTERNAL_ERROR", "Order status could not be checked.");
    if (!current) throw new NotFoundError("Order not found or not editable.");

    const previousStatus = String(current.status);
    const nextStatus = input.status;
    const allowed = nextStatus === previousStatus
      || (nextStatus === "disputed" && ["confirmed", "in_transit"].includes(previousStatus))
      || (nextStatus === "cancelled" && ["pending", "negotiating"].includes(previousStatus))
      || (req.auth.role === "farmer" && (
        (previousStatus === "pending" && nextStatus === "negotiating")
        || (previousStatus === "confirmed" && nextStatus === "in_transit")
      ))
      || (req.auth.role === "buyer" && (
        (previousStatus === "negotiating" && nextStatus === "confirmed")
        || (previousStatus === "in_transit" && nextStatus === "delivered")
      ));
    if (!allowed) throw new ConflictError("This order status transition is not allowed.");

    let builder = deps.userClient(req.auth.token).from("orders").update({
      status: nextStatus,
      ...(nextStatus === "confirmed" ? { confirmed_at: new Date().toISOString() } : {}),
      ...(nextStatus === "delivered" ? { delivered_at: new Date().toISOString() } : {}),
    }).eq("id", id);
    if (req.auth.role === "buyer") builder = builder.eq("buyer_id", req.auth.userId);
    else if (req.auth.role === "farmer") builder = builder.eq("farmer_id", req.auth.userId);
    else throw new ForbiddenError();
    const { data, error } = await builder.select("*").maybeSingle();
    if (error || !data) throw new NotFoundError("Order not found or not editable.");
    sendSuccess(res, data);
  }));
  return router;
}
