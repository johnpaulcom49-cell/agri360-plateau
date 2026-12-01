export const ROLES = [
  "farmer",
  "buyer",
  "expert",
  "logistics_provider",
  "storage_manager",
  "government_admin",
] as const;

export type Role = (typeof ROLES)[number];

export const SELF_SERVICE_ROLES: readonly Role[] = [
  "farmer",
  "buyer",
  "expert",
  "logistics_provider",
  "storage_manager",
];

export const STATUS = {
  farms: ["active", "inactive"] as const,
  farmCrops: ["planned", "growing", "harvested", "failed"] as const,
  harvests: ["planned", "recorded", "assessed"] as const,
  risk: ["low", "moderate", "high", "unknown"] as const,
  diagnosis: ["draft", "completed", "escalated", "closed"] as const,
  verification: ["unverified", "pending", "in_review", "approved", "rejected"] as const,
} as const;

export const BUCKETS = {
  avatars: "avatars",
  farmPhotos: "farm-photos",
  diagnosisImages: "diagnosis-images",
  productPhotos: "product-photos",
  facilityPhotos: "facility-photos",
  documents: "verification-documents",
} as const;

export type Bucket = (typeof BUCKETS)[keyof typeof BUCKETS];

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 20;
