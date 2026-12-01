import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { makeTestApp } from "./test-app.ts";

const password = "StrongPass123!";
const cropId = "11111111-1111-4111-8111-111111111111";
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
  ctx.fake.db.crops = [
    {
      id: cropId,
      name: "Maize",
      slug: "maize",
      scientific_name: "Zea mays",
      category: "cereal",
      is_active: true,
    },
  ];
});

describe("AI FarmDoctor", () => {
  it("analyses uploaded crop images and saves a non-confirmed diagnosis", async () => {
    const farmer = await registerAndLogin("doctor-farmer@test.local");
    const res = await request(ctx.app)
      .post("/api/v1/diagnoses")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({
        cropId,
        symptomsText: "Brown spots appeared on the lower leaves after heavy rain.",
        images: [
          {
            storagePath: `${farmer.userId}/leaf-1.jpg`,
            mimeType: "image/jpeg",
            sizeBytes: 150000,
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.is_lab_confirmed).toBe(false);
    expect(res.body.data.ai_assessment.disclaimers.length).toBeGreaterThan(0);
    expect(ctx.fake.db.diagnosis_images).toHaveLength(1);
  });

  it("rejects image paths that do not belong to the authenticated user", async () => {
    const farmer = await registerAndLogin("doctor-farmer2@test.local");
    const res = await request(ctx.app)
      .post("/api/v1/diagnoses")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({
        cropId,
        symptomsText: "Leaves show unusual yellowing near the veins.",
        images: [
          {
            storagePath: "00000000-0000-4000-8000-000000000000/leaf.jpg",
            mimeType: "image/jpeg",
            sizeBytes: 150000,
          },
        ],
      });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("FORBIDDEN");
  });

  it("lets a farmer escalate a case and an approved expert review an assigned case", async () => {
    const farmer = await registerAndLogin("doctor-farmer3@test.local");
    const diagnosis = await request(ctx.app)
      .post("/api/v1/diagnoses")
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({
        cropId,
        symptomsText: "Spots are spreading across several maize plants.",
        images: [{ storagePath: `${farmer.userId}/leaf.jpg`, mimeType: "image/jpeg", sizeBytes: 120000 }],
      });
    expect(diagnosis.status).toBe(201);

    const escalated = await request(ctx.app)
      .post(`/api/v1/diagnoses/${diagnosis.body.data.id}/request-expert`)
      .set("Authorization", `Bearer ${farmer.token}`)
      .send({ notes: "Please review the affected leaves." });
    expect(escalated.status).toBe(200);
    expect(escalated.body.data.status).toBe("escalated");

    const expert = await registerAndLogin("doctor-expert@test.local", "expert");
    const expertProfileId = "22222222-2222-4222-8222-222222222222";
    ctx.fake.db.expert_profiles = [
      {
        id: expertProfileId,
        profile_id: expert.userId,
        specialization: "crop pathology",
        is_approved: true,
        availability_status: "available",
      },
    ];

    const admin = await registerAndLogin("doctor-admin@test.local");
    ctx.setRole(admin.userId, "government_admin");
    const assigned = await request(ctx.app)
      .post("/api/v1/expert/cases")
      .set("Authorization", `Bearer ${admin.token}`)
      .send({ diagnosisId: diagnosis.body.data.id, expertProfileId });
    expect(assigned.status).toBe(201);

    const cases = await request(ctx.app)
      .get("/api/v1/expert/cases")
      .set("Authorization", `Bearer ${expert.token}`);
    expect(cases.status).toBe(200);
    expect(cases.body.data).toHaveLength(1);

    const reviewed = await request(ctx.app)
      .patch(`/api/v1/expert/cases/${assigned.body.data.id}`)
      .set("Authorization", `Bearer ${expert.token}`)
      .send({ expertNotes: "Visual review requires a clearer photograph of the leaf underside." });
    expect(reviewed.status).toBe(200);
    expect(reviewed.body.data.status).toBe("in_progress");
  });

  it("denies marketplace buyers access to diagnosis creation", async () => {
    const buyer = await registerAndLogin("doctor-buyer@test.local", "buyer");
    const res = await request(ctx.app)
      .post("/api/v1/diagnoses")
      .set("Authorization", `Bearer ${buyer.token}`)
      .send({
        cropId,
        symptomsText: "Leaves show symptoms that need review.",
        images: [{ storagePath: `${buyer.userId}/leaf.jpg`, mimeType: "image/jpeg", sizeBytes: 100000 }],
      });
    expect(res.status).toBe(403);
  });
});
