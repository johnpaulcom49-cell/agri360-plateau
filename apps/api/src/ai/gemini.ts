import { z } from "zod";
import { AppError } from "../lib/errors.js";
import type { AppConfig } from "../config/env.js";
import {
  ASSISTANT_PROMPT_VERSION,
  HARVEST_RISK_PROMPT_VERSION,
  DIAGNOSIS_PROMPT_VERSION,
  type AiService,
  type AssistantReply,
  type DiagnosisAssessment,
} from "./types.js";

const conditionSchema = z.object({
  name: z.string().min(1).max(160),
  likelihood: z.enum(["low", "moderate", "high"]),
  confidence: z.number().min(0).max(1).nullable(),
  supportingObservations: z.array(z.string().max(400)).max(8).default([]),
  possibleCauses: z.array(z.string().max(400)).max(8).default([]),
  recommendedActions: z.array(z.string().max(400)).max(8).default([]),
  uncertainty: z.string().max(600).default(""),
});

const diagnosisSchema = z.object({
  summary: z.string().min(1).max(1200),
  imageQuality: z.enum(["sufficient", "needs_better_photo"]),
  requestedClarifications: z.array(z.string().max(300)).max(8).default([]),
  possibleConditions: z.array(conditionSchema).max(6).default([]),
  disclaimers: z.array(z.string().max(400)).max(8).default([]),
});

const assistantSchema = z.object({
  content: z.string().min(1).max(4000),
  safetyFlags: z.array(z.string().max(120)).max(8).default([]),
});

const harvestRiskSchema = z.object({
  riskLevel: z.enum(["low", "moderate", "high", "unknown"]),
  observedConditions: z.array(z.string().max(160)).max(20).default([]),
  recommendationText: z.string().min(1).max(4000),
});

const candidateSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z.object({
          parts: z.array(z.object({ text: z.string().optional() }).passthrough()).optional(),
        }),
      }),
    )
    .min(1),
});

const DIAGNOSIS_RULES = [
  "You are a crop diagnostic assistant, not a laboratory.",
  "Only describe what is visible in the supplied photographs and text.",
  "Never state a confirmed laboratory diagnosis.",
  "Never invent symptoms, crop facts, local research or pesticide products.",
  "Do not provide chemical dosage, mixing or application instructions.",
  "Prefer scouting, isolation, hygiene, irrigation review and professional assistance.",
  "If image quality is poor, return imageQuality needs_better_photo and request clearer photos.",
  "Always express uncertainty and recommend confirmation by an agricultural expert or lab where appropriate.",
].join("\n");

const ASSISTANT_RULES = [
  "You are an agricultural assistant for Plateau State, Nigeria.",
  "Give practical general guidance on crop management, planting, harvest, soil, irrigation, pests, diseases, post-harvest handling and best practice.",
  "Consider Plateau State conditions only at a general level; do not invent local studies or precise local statistics.",
  "Clearly separate established practice from uncertain suggestions.",
  "Never provide chemical dosage, mixing ratios or unsafe pesticide instructions.",
  "Encourage consultation with a qualified agricultural professional for uncertain, severe or regulated situations.",
  "Say when information is insufficient.",
].join("\n");

const HARVEST_RISK_RULES = [
  "You are supporting qualitative harvest risk review, not making verified measurements.",
  "Only use the supplied harvest information.",
  "Never invent spoilage percentages, shelf-life estimates, weather, distances or research findings.",
  "Return unknown when reliable evidence is insufficient.",
  "Recommend general handling and professional assistance where appropriate.",
  "Do not provide unsafe chemical instructions.",
].join("\n");

function extractText(payload: unknown): string {
  const parsed = candidateSchema.safeParse(payload);
  if (!parsed.success) throw new AppError(502, "AI_ERROR", "The AI service returned an unexpected shape.");
  const text = parsed.data.candidates[0]?.content.parts?.map((part) => part.text ?? "").join("").trim();
  if (!text) throw new AppError(502, "AI_ERROR", "The AI service returned an empty response.");
  return text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(502, "AI_ERROR", "The AI service did not return valid structured output.");
  }
}

export function createGeminiAiService(config: AppConfig): AiService {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.geminiModel)}:generateContent`;

  async function generate(
    parts: Array<Record<string, unknown>>,
    generationConfig: Record<string, unknown>,
  ): Promise<string> {
    if (!config.geminiApiKey) {
      throw new AppError(503, "AI_NOT_CONFIGURED", "AI features are not configured on this server.");
    }

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": config.geminiApiKey,
        },
        body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig }),
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new AppError(502, "AI_UNAVAILABLE", "The AI service could not be reached.");
    }

    if (!response.ok) {
      throw new AppError(502, "AI_UNAVAILABLE", `The AI service returned HTTP ${response.status}.`);
    }

    return extractText(await response.json());
  }

  return {
    async analyzeDiagnosis(input) {
      const imageParts = input.images.slice(0, 4).map((image) => ({
        inline_data: { mime_type: image.mimeType, data: image.base64 },
      }));
      const prompt = [
        DIAGNOSIS_RULES,
        `Crop: ${input.cropName}`,
        `Farmer observations: ${input.symptomsText}`,
        "Return strict JSON matching the requested schema.",
      ].join("\n\n");

      const parsed = diagnosisSchema.safeParse(
        parseJson(
          await generate(
            [
              { text: prompt },
              ...imageParts,
              {
                text: JSON.stringify({
                  summary: "string",
                  imageQuality: "sufficient | needs_better_photo",
                  requestedClarifications: ["string"],
                  possibleConditions: [
                    {
                      name: "string",
                      likelihood: "low | moderate | high",
                      confidence: 0,
                      supportingObservations: ["string"],
                      possibleCauses: ["string"],
                      recommendedActions: ["string"],
                      uncertainty: "string",
                    },
                  ],
                  disclaimers: ["string"],
                }),
              },
            ],
            { temperature: 0.2, responseMimeType: "application/json" },
          ),
        ),
      );

      if (!parsed.success) {
        throw new AppError(502, "AI_ERROR", "The AI diagnosis output failed validation.");
      }

      const assessment: DiagnosisAssessment = {
        ...parsed.data,
        disclaimers:
          parsed.data.disclaimers.length > 0
            ? parsed.data.disclaimers
            : [
                "AI assessment is not a confirmed laboratory diagnosis.",
                "Consult an agricultural expert before applying any treatment.",
              ],
        modelVersion: config.geminiModel,
        promptVersion: DIAGNOSIS_PROMPT_VERSION,
      };
      return assessment;
    },

    async chat(input) {
      const history = input.history.slice(-12).map((message) => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      }));
      const prompt = [
        ASSISTANT_RULES,
        `Conversation context: ${input.contextType}`,
        `Question: ${input.question}`,
        "Return strict JSON with content and safetyFlags.",
      ].join("\n\n");

      const parsed = assistantSchema.safeParse(
        parseJson(
          await generate(
            [...history, { text: prompt }],
            { temperature: 0.3, responseMimeType: "application/json" },
          ),
        ),
      );
      if (!parsed.success) {
        throw new AppError(502, "AI_ERROR", "The assistant output failed validation.");
      }

      const reply: AssistantReply = {
        content: parsed.data.content,
        safetyFlags: parsed.data.safetyFlags,
        modelVersion: config.geminiModel,
        promptVersion: ASSISTANT_PROMPT_VERSION,
      };
      return reply;
    },
    async assessHarvest(input) {
      const prompt = [
        HARVEST_RISK_RULES,
        `Farm: ${input.farmName}`,
        `Crop: ${input.cropName ?? "Not linked"}`,
        `Harvest date: ${input.harvestDate}`,
        `Quantity: ${input.quantity} ${input.unit}`,
        `Observed condition: ${input.observedCondition ?? "Not recorded"}`,
        `Recorded storage status: ${input.storageStatus}`,
        "Return strict JSON with riskLevel, observedConditions and recommendationText.",
      ].join("\n\n");
      const parsed = harvestRiskSchema.safeParse(
        parseJson(
          await generate(
            [
              { text: prompt },
              {
                text: JSON.stringify({
                  riskLevel: "low | moderate | high | unknown",
                  observedConditions: ["string"],
                  recommendationText: "string",
                }),
              },
            ],
            { temperature: 0.2, responseMimeType: "application/json" },
          ),
        ),
      );
      if (!parsed.success) {
        throw new AppError(502, "AI_ERROR", "The harvest risk output failed validation.");
      }
      return {
        ...parsed.data,
        modelVersion: config.geminiModel,
        promptVersion: HARVEST_RISK_PROMPT_VERSION,
      };
    },
  };
}
