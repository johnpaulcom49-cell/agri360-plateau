export interface CropOption {
  id: string;
  name: string;
  category: string | null;
  scientific_name: string | null;
}

export interface DiagnosisCondition {
  name: string;
  likelihood: "low" | "moderate" | "high";
  confidence: number | null;
  supportingObservations: string[];
  possibleCauses: string[];
  recommendedActions: string[];
  uncertainty: string;
}

export interface DiagnosisAssessment {
  summary: string;
  imageQuality: "sufficient" | "needs_better_photo";
  requestedClarifications: string[];
  possibleConditions: DiagnosisCondition[];
  disclaimers: string[];
  modelVersion: string;
  promptVersion: string;
}

export interface DiagnosisRecord {
  id: string;
  crop_id: string;
  symptoms_text: string;
  status: "draft" | "completed" | "escalated" | "closed";
  is_lab_confirmed: boolean;
  ai_assessment: DiagnosisAssessment;
  created_at: string;
  diagnosis_images?: Array<{ id: string; storage_path: string }>;
}

export interface FarmRecord {
  id: string;
  name: string;
  farm_type: "crop" | "mixed" | "other";
  size_hectares: number;
  ownership_type: "owned" | "leased" | "sharecropped" | "other";
  lga: string;
  state: string;
  status: "active" | "inactive";
  created_at: string;
  farm_crops?: FarmCropRecord[];
}

export interface FarmCropRecord {
  id: string;
  farm_id: string;
  crop_id: string;
  planting_date: string | null;
  expected_harvest_date: string | null;
  area_hectares: number | null;
  status: "planned" | "growing" | "harvested" | "failed";
  notes: string | null;
  crops?: { id: string; name: string; category: string };
}

export interface HarvestRecord {
  id: string;
  farm_id: string;
  farm_crop_id: string | null;
  harvest_date: string;
  quantity: number;
  unit: "kg" | "tonne";
  observed_condition: "excellent" | "good" | "fair" | "poor" | null;
  storage_status: "unrecorded" | "stored" | "sold" | "transferred" | "other";
  notes: string | null;
  created_at: string;
}
