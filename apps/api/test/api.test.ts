import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { makeTestApp } from "./test-app.ts";

const password = "StrongPass123!";
let ctx: ReturnType<typeof makeTestApp>;

async function registerAndLogin(email: string, role = "farmer") {
  const registered = await request(ctx.app)
    .post("/api/v1/auth/register")
    .send({ email, password, fullName: "Test User", role });
  expect(registered.status).toBe(201);
  const loggedIn = await request(ctx.app).post("/api/v1/auth/login").send({ email, password });
  expect(loggedIn.status).toBe(200);
  return {
    userId: registered.body.data.userId as string,
    token: loggedIn.body.data.accessToken as string,
  };
}

beforeEach(() => {
  ctx = makeTestApp();
});

describe("API foundation", () => {
  it("reports health without claiming integrations are operational", async () => {
    const res = await request(ctx.app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.integrationsConfigured).toEqual({
      gemini: false,
      googleMaps: false,
      whatsapp: false,
    });
  });

  it("uses a consistent success and error envelope", async () => {
    const ok = await request(ctx.app).get("/health");
    expect(ok.body).toMatchObject({ success: true, data: expect.any(Object) });

    const bad = await request(ctx.app).get("/api/v1/farms");
    expect(bad.status).toBe(401);
    expect(bad.body).toMatchObject({
      success: false,
      error: { code: "UNAUTHORIZED" },
    });
  });

  it("reports database readiness from the Supabase profile connection", async () => {
    const res = await request(ctx.app).get("/ready");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      success: true,
      data: { status: "ready", database: "connected" },
    });
  });
});

describe("authentication and role assignment", () => {
  it("rejects self-assignment of the government administrator role", async () => {
    const res = await request(ctx.app)
      .post("/api/v1/auth/register")
      .send({ email: "gov@test.local", password, fullName: "Attempt", role: "government_admin" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("registers a farmer and issues a usable session", async () => {
    const user = await registerAndLogin("farmer1@test.local");
    expect(user.token).toMatch(/^access-token-/);

    const me = await request(ctx.app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${user.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.role).toBe("farmer");
  });
});

describe("role-based authorisation", () => {
  it("allows farmers to create farms but forbids buyers", async () => {
    const farmer = await registerAndLogin("farmer2@test.local", "farmer");
    const buyer = await registerAndLogin("buyer1@test.local", "buyer");
    const payload = {
      name: "Test Farm",
      sizeHectares: 2.5,
      lga: "Jos North",
      state: "Plateau",
    };

    const allowed = await request(ctx.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send(payload);
    expect(allowed.status).toBe(201);
    expect(allowed.body.data.owner_id).toBe(farmer.userId);

    const denied = await request(ctx.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${buyer.token}`)
      .send(payload);
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("FORBIDDEN");
  });

  it("scopes farm lists to the authenticated owner", async () => {
    const a = await registerAndLogin("farmer-a@test.local");
    const b = await registerAndLogin("farmer-b@test.local");
    for (const token of [a.token, b.token]) {
      const created = await request(ctx.app)
        .post("/api/v1/farms")
        .set("Authorization", `Bearer ${token}`)
        .send({ name: "Owned Farm", sizeHectares: 1, lga: "Jos North" });
      expect(created.status).toBe(201);
    }

    const list = await request(ctx.app)
      .get("/api/v1/farms")
      .set("Authorization", `Bearer ${a.token}`);
    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].owner_id).toBe(a.userId);
    expect(list.body.meta.total).toBe(1);
  });

  it("restricts government endpoints to government administrators", async () => {
    const farmer = await registerAndLogin("farmer3@test.local");
    const denied = await request(ctx.app)
      .get("/api/v1/government/overview")
      .set("Authorization", `Bearer ${farmer.token}`);
    expect(denied.status).toBe(403);

    ctx.setRole(farmer.userId, "government_admin");
    const allowed = await request(ctx.app)
      .get("/api/v1/government/overview")
      .set("Authorization", `Bearer ${farmer.token}`);
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.source).toBe("live platform records");
  });
});

describe("harvest validation", () => {
  it("records a harvest and rejects invented spoilage percentages", async () => {
    const farmer = await registerAndLogin("farmer4@test.local");
    const farm = await request(ctx.app)
      .post("/api/v1/farms")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ name: "Harvest Farm", sizeHectares: 3, lga: "Barkin Ladi" });

    const created = await request(ctx.app)
      .post("/api/v1/harvests")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ farmId: farm.body.data.id, quantity: 120, unit: "kg", observedCondition: "good" });
    expect(created.status).toBe(201);

    const invented = await request(ctx.app)
      .post(`/api/v1/harvests/${created.body.data.id}/risk-assessments`)
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({
        source: "farmer_report",
        riskLevel: "high",
        spoilagePercentage: 37,
        shelfLifeDays: 4,
      });
    expect(invented.status).toBe(400);
    expect(invented.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("verification workflow", () => {
  it("requires an authorised decision before government access is granted", async () => {
    const applicant = await registerAndLogin("applicant@test.local");
    const requestRes = await request(ctx.app)
      .post("/api/v1/auth/government-access-request")
      .set("Authorization", `Bearer ${applicant.token}`)
      .send({ fullName: "Applicant", roleTitle: "Planning Officer", justification: "Official access request" });
    expect(requestRes.status).toBe(201);
    expect(requestRes.body.data.subject_type).toBe("government_admin");

    const meBefore = await request(ctx.app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${applicant.token}`);
    expect(meBefore.body.data.role).toBe("farmer");

    const admin = await registerAndLogin("admin@test.local");
    ctx.setRole(admin.userId, "government_admin");

    const decision = await request(ctx.app)
      .post(`/api/v1/government/verifications/${requestRes.body.data.id}/decision`)
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ decision: "approved", reason: "Verified official request" });
    expect(decision.status).toBe(200);

    const meAfter = await request(ctx.app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${applicant.token}`);
    expect(meAfter.body.data.role).toBe("government_admin");
  });
});

describe("planned modules", () => {
  it("returns 501 instead of pretending an unimplemented module works", async () => {
    const farmer = await registerAndLogin("farmer5@test.local");
    const res = await request(ctx.app)
      .get("/api/v1/announcements")
      .set("Authorization", `Bearer ${farmer.token}`);
    expect(res.status).toBe(501);
    expect(res.body.error.code).toBe("NOT_IMPLEMENTED");
  });
});
