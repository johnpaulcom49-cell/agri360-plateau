import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { makeTestApp } from "./test-app.ts";

const password = "StrongPass123!";
let ctx: ReturnType<typeof makeTestApp>;

async function register(email: string, role = "farmer") {
  const registered = await request(ctx.app)
    .post("/api/v1/auth/register")
    .send({ email, password, fullName: "Test User", role });
  expect(registered.status).toBe(201);
  const loggedIn = await request(ctx.app).post("/api/v1/auth/login").send({ email, password });
  expect(loggedIn.status).toBe(200);
  return { userId: registered.body.data.userId as string, token: loggedIn.body.data.accessToken as string };
}

beforeEach(() => {
  ctx = makeTestApp();
});

describe("Marketplace API", () => {
  it("publishes listings from drafts and requires buyer verification before enquiries", async () => {
    const farmer = await register("market-farmer@test.local", "farmer");
    const buyer = await register("market-buyer@test.local", "buyer");
    const listing = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({
        title: "Fresh maize",
        description: "Actual harvested maize.",
        quantityAvailable: 100,
        unit: "kg",
        priceAmount: 450,
        locationLga: "Jos North",
      });
    expect(listing.status).toBe(201);
    expect(listing.body.data.status).toBe("draft");

    const published = await request(ctx.app)
      .patch(`/api/v1/products/${listing.body.data.id}`)
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ status: "active" });
    expect(published.status).toBe(200);

    const catalogue = await request(ctx.app).get("/api/v1/products");
    expect(catalogue.status).toBe(200);
    expect(catalogue.body.data).toHaveLength(1);

    const unverifiedEnquiry = await request(ctx.app)
      .post("/api/v1/enquiries")
      .set("Authorization", `Bearer ${buyer.token}`)
      .send({ productId: listing.body.data.id, message: "Can I buy 20 kg?", quantityRequested: 20 });
    expect(unverifiedEnquiry.status).toBe(403);

    const buyerProfile = ctx.fake.db.profiles.find((profile) => profile.id === buyer.userId);
    if (!buyerProfile) throw new Error("Registered buyer profile is missing from the test fixture.");
    buyerProfile.verification_status = "approved";

    const enquiry = await request(ctx.app)
      .post("/api/v1/enquiries")
      .set("Authorization", `Bearer ${buyer.token}`)
      .send({ productId: listing.body.data.id, message: "Can I buy 20 kg?", quantityRequested: 20 });
    expect(enquiry.status).toBe(201);
    expect(enquiry.body.data.farmer_id).toBe(farmer.userId);

    const oversizedOrder = await request(ctx.app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${buyer.token}`)
      .send({ items: [{ productId: listing.body.data.id, quantity: 101 }] });
    expect(oversizedOrder.status).toBe(400);

    const order = await request(ctx.app)
      .post("/api/v1/orders")
      .set("Authorization", `Bearer ${buyer.token}`)
      .send({ items: [{ productId: listing.body.data.id, quantity: 20 }] });
    expect(order.status).toBe(201);

    const buyerCannotConfirm = await request(ctx.app)
      .patch(`/api/v1/orders/${order.body.data.id}/status`)
      .set("Authorization", `Bearer ${buyer.token}`)
      .send({ status: "confirmed" });
    expect(buyerCannotConfirm.status).toBe(409);

    for (const [token, status] of [
      [farmer.token, "negotiating"],
      [buyer.token, "confirmed"],
      [farmer.token, "in_transit"],
      [buyer.token, "delivered"],
    ]) {
      const updated = await request(ctx.app)
        .patch(`/api/v1/orders/${order.body.data.id}/status`)
        .set("Authorization", `Bearer ${token}`)
        .send({ status });
      expect(updated.status).toBe(200);
      expect(updated.body.data.status).toBe(status);
    }
  });

  it("prevents a buyer from publishing listings", async () => {
    const buyer = await register("listing-buyer@test.local", "buyer");
    const result = await request(ctx.app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${buyer.token}`)
      .send({ title: "Unauthorized", quantityAvailable: 1, unit: "kg", priceAmount: 1, locationLga: "Jos North" });
    expect(result.status).toBe(403);
  });
});

describe("Storage and Logistics API", () => {
  it("registers storage and logistics resources only for the matching roles", async () => {
    const manager = await register("storage-manager@test.local", "storage_manager");
    const provider = await register("logistics-provider@test.local", "logistics_provider");
    const farmer = await register("logistics-farmer@test.local", "farmer");

    const facility = await request(ctx.app)
      .post("/api/v1/storage/facilities")
      .set("Authorization", `Bearer ${manager.token}`)
      .send({
        name: "Plateau Test Warehouse",
        facilityType: "warehouse",
        addressText: "Test address",
        lga: "Jos North",
        latitude: 9.8965,
        longitude: 8.8583,
        capacityTotal: 500,
        capacityUnit: "kg",
      });
    expect(facility.status).toBe(201);
    expect(facility.body.data.verification_status).toBe("unverified");
    const ownFacilities = await request(ctx.app)
      .get("/api/v1/storage/facilities/mine?pageSize=50")
      .set("Authorization", `Bearer ${manager.token}`);
    expect(ownFacilities.status).toBe(200);
    expect(ownFacilities.body.data[0].id).toBe(facility.body.data.id);

    const availability = await request(ctx.app)
      .post(`/api/v1/storage/facilities/${facility.body.data.id}/availability`)
      .set("Authorization", `Bearer ${manager.token}`)
      .send({ availableFrom: "2027-01-01", availableTo: "2027-02-01", capacityAvailable: 100, status: "open" });
    expect(availability.status).toBe(201);

    const logistics = await request(ctx.app)
      .post("/api/v1/logistics/providers")
      .set("Authorization", `Bearer ${provider.token}`)
      .send({ businessName: "Plateau Transport", serviceLgas: ["Jos North", "Barkin Ladi"] });
    expect(logistics.status).toBe(201);
    expect(logistics.body.data.verification_status).toBe("unverified");
    expect(logistics.body.data.status).toBe("inactive");
    const ownProvider = await request(ctx.app)
      .get("/api/v1/logistics/providers/mine")
      .set("Authorization", `Bearer ${provider.token}`);
    expect(ownProvider.status).toBe(200);
    expect(ownProvider.body.data.id).toBe(logistics.body.data.id);

    const farm = await request(ctx.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ name: "Synthetic Demo Farm", sizeHectares: 2, lga: "Jos North" });
    expect(farm.status).toBe(201);
    const transport = await request(ctx.app)
      .post("/api/v1/transport-requests")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({
        logisticsProviderId: logistics.body.data.id,
        originFarmId: farm.body.data.id,
        destinationType: "storage",
        destinationAddressText: "Synthetic demo destination",
        requestedDate: "2027-01-10",
        goodsDescription: "Synthetic maize sample",
        estimatedQuantity: 10,
      });
    expect(transport.status).toBe(201);

    const farmerCannotQuote = await request(ctx.app)
      .patch(`/api/v1/transport-requests/${transport.body.data.id}/status`)
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ status: "quoted", quotedAmount: 1000 });
    expect(farmerCannotQuote.status).toBe(409);

    for (const [token, status, quotedAmount] of [
      [provider.token, "quoted", 1000],
      [farmer.token, "accepted", undefined],
      [provider.token, "in_transit", undefined],
      [farmer.token, "delivered", undefined],
    ]) {
      const updated = await request(ctx.app)
        .patch(`/api/v1/transport-requests/${transport.body.data.id}/status`)
        .set("Authorization", `Bearer ${token}`)
        .send({ status, ...(quotedAmount === undefined ? {} : { quotedAmount }) });
      expect(updated.status).toBe(200);
      expect(updated.body.data.status).toBe(status);
    }

    const denied = await request(ctx.app)
      .post("/api/v1/logistics/providers")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ businessName: "Unauthorized", serviceLgas: ["Jos North"] });
    expect(denied.status).toBe(403);
  });
});

describe("AI Assistant API", () => {
  it("creates a conversation and exchanges messages", async () => {
    const farmer = await register("assistant-farmer@test.local", "farmer");
    const conversation = await request(ctx.app)
      .post("/api/v1/ai/conversations")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ title: "Maize planning", contextType: "crop" });
    expect(conversation.status).toBe(201);

    const reply = await request(ctx.app)
      .post(`/api/v1/ai/conversations/${conversation.body.data.id}/messages`)
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ question: "How should I prepare soil for maize?" });
    expect(reply.status).toBe(201);
    expect(reply.body.data.role).toBe("assistant");

    const thread = await request(ctx.app)
      .get(`/api/v1/ai/conversations/${conversation.body.data.id}/messages`)
      .set("Authorization", `Bearer ${farmer.token}`);
    expect(thread.status).toBe(200);
    expect(thread.body.data.messages.length).toBeGreaterThanOrEqual(2);
  });

  it("does not allow one farmer to read another farmer's conversation", async () => {
    const owner = await register("assistant-owner@test.local", "farmer");
    const other = await register("assistant-other@test.local", "farmer");
    const conversation = await request(ctx.app)
      .post("/api/v1/ai/conversations")
      .set("Authorization", `Bearer ${owner.token}`)
      .send({ title: "Private chat", contextType: "crop" });
    expect(conversation.status).toBe(201);

    const denied = await request(ctx.app)
      .get(`/api/v1/ai/conversations/${conversation.body.data.id}/messages`)
      .set("Authorization", `Bearer ${other.token}`);
    expect(denied.status).toBe(404);
  });
});
