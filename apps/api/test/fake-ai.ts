import type { AiService } from "../src/ai/types.js";

export const fakeAi: AiService = {
  async analyzeDiagnosis(input) {
    return {
      summary: `Possible issue observed on ${input.cropName}; expert confirmation is recommended.`,
      imageQuality: "sufficient",
      requestedClarifications: [],
      possibleConditions: [
        {
          name: "Possible leaf spot",
          likelihood: "moderate",
          confidence: 0.62,
          supportingObservations: input.symptomsText ? [input.symptomsText] : ["Photograph shows leaf markings"],
          possibleCauses: ["Fungal or environmental causes need to be distinguished"],
          recommendedActions: ["Inspect affected leaves", "Consult an agricultural expert before treatment"],
          uncertainty: "Visual assessment only; laboratory confirmation is not available.",
        },
      ],
      disclaimers: [
        "AI assessment is not a confirmed laboratory diagnosis.",
        "Do not apply chemicals without qualified advice.",
      ],
      modelVersion: "test-gemini-model",
      promptVersion: "farmdoctor-test",
    };
  },
  async chat(input) {
    return {
      content: `General guidance for: ${input.question}. Confirm local conditions with an agricultural professional.`,
      modelVersion: "test-gemini-model",
      promptVersion: "assistant-test",
      safetyFlags: [],
    };
  },
  async assessHarvest(input) {
    return {
      riskLevel: "unknown",
      observedConditions: input.observedCondition ? [input.observedCondition] : [],
      recommendationText: "Store the harvest according to actual facility guidance and consult a qualified expert if conditions are uncertain.",
      modelVersion: "test-gemini-model",
      promptVersion: "harvest-risk-test",
    };
  },
};
