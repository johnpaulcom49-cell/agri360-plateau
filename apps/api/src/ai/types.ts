export const DIAGNOSIS_PROMPT_VERSION = "farmdoctor-2026-11-v1";
export const ASSISTANT_PROMPT_VERSION = "assistant-2026-11-v1";
export const HARVEST_RISK_PROMPT_VERSION = "harvest-risk-2026-11-v1";

export type Likelihood = "low" | "moderate" | "high";
export type ImageQuality = "sufficient" | "needs_better_photo";

export interface DiagnosisImageInput {
  mimeType: string;
  base64: string;
}

export interface DiagnosisCondition {
  name: string;
  likelihood: Likelihood;
  confidence: number | null;
  supportingObservations: string[];
  possibleCauses: string[];
  recommendedActions: string[];
  uncertainty: string;
}

export interface DiagnosisAssessment {
  summary: string;
  imageQuality: ImageQuality;
  requestedClarifications: string[];
  possibleConditions: DiagnosisCondition[];
  disclaimers: string[];
  modelVersion: string;
  promptVersion: string;
}

export interface AssistantReply {
  content: string;
  modelVersion: string;
  promptVersion: string;
  safetyFlags: string[];
}

export interface AiService {
  analyzeDiagnosis(input: {
    cropName: string;
    symptomsText: string;
    images: DiagnosisImageInput[];
  }): Promise<DiagnosisAssessment>;
  chat(input: {
    question: string;
    contextType: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
  }): Promise<AssistantReply>;
  assessHarvest(input: {
    farmName: string;
    cropName: string | null;
    harvestDate: string;
    quantity: number;
    unit: string;
    observedCondition: string | null;
    storageStatus: string;
  }): Promise<{
    riskLevel: "low" | "moderate" | "high" | "unknown";
    observedConditions: string[];
    recommendationText: string;
    modelVersion: string;
    promptVersion: string;
  }>;
}
