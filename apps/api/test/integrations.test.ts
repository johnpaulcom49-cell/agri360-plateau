import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { makeTestApp } from "./test-app.ts";

const password = "StrongPass123!";
let ctx: ReturnType<typeof makeTestApp>;

async function registerGovernment() {
  const registered = await request(ctx.app)
    .post("/api/v1/auth/register")
    .send({ email: "integration-admin@test.local", password, fullName: "Admin", role: "farmer" });
  expect(registered.status).toBe(201);
  ctx.setRole(registered.body.data.userId, "government_admin");
  const loggedIn = await request(ctx.app).post("/api/v1/auth/login").send({
    email: "integration-admin@test.local",
    password,
  });
  return loggedIn.body.data.accessToken as string;
}

beforeEach(() => {
  ctx = makeTestApp();
});

describe("Step 5 integration fallbacks", () => {
  it("reports unconfigured Maps state without a fabricated key", async () => {
    const response = await request(ctx.app).get("/api/v1/maps/config");
    expect(response.status).toBe(200);
    expect(response.body.data.configured).toBe(false);
    expect(response.body.data.browserKey).toBeNull();
  });

  it("uses a clearly labelled WhatsApp development fallback", async () => {
    const token = await registerGovernment();
    const response = await request(ctx.app)
      .post("/api/v1/notifications/whatsapp/test")
      .set("Authorization", `Bearer ${token}`)
      .send({ phone: "+2348012345678", message: "Test notification" });
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({
      status: "development_fallback",
      delivered: false,
    });
  });

  it("verifies WhatsApp webhook challenges with the configured token", async () => {
    const response = await request(ctx.app)
      .get("/api/v1/notifications/whatsapp")
      .query({ "hub.mode": "subscribe", "hub.verify_token": "", "hub.challenge": "test-challenge" });
    expect(response.status).toBe(403);
  });
});
