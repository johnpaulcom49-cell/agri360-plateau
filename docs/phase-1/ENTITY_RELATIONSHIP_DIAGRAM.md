# AGRI360 PLATEAU — Entity Relationship Diagram

This diagram summarizes the principal tables represented by migrations. It is not a substitute for the executable SQL schema. See [database guide](../DATABASE.md).

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : identifies
  PROFILES ||--o{ FARMS : owns
  FARMS ||--o{ FARM_LOCATIONS : has
  FARMS ||--o{ FARM_CROPS : grows
  CROPS ||--o{ FARM_CROPS : reference
  FARMS ||--o{ HARVESTS : records
  FARM_CROPS o|--o{ HARVESTS : harvest_of
  HARVESTS ||--o{ HARVEST_RISK_ASSESSMENTS : assessed
  PROFILES ||--o{ CROP_DIAGNOSES : submits
  FARMS o|--o{ CROP_DIAGNOSES : related
  CROP_DIAGNOSES ||--o{ DIAGNOSIS_IMAGES : includes
  CROP_DIAGNOSES ||--o{ EXPERT_CASES : escalates
  EXPERT_PROFILES ||--o{ EXPERT_CASES : assigned
  PROFILES ||--o{ MARKETPLACE_PRODUCTS : lists
  MARKETPLACE_CATEGORIES o|--o{ MARKETPLACE_PRODUCTS : classifies
  MARKETPLACE_PRODUCTS ||--o{ BUYER_ENQUIRIES : receives
  PROFILES ||--o{ BUYER_ENQUIRIES : buyer
  PROFILES ||--o{ BUYER_ENQUIRIES : farmer
  PROFILES ||--o{ ORDERS : buyer
  PROFILES ||--o{ ORDERS : farmer
  ORDERS ||--|{ ORDER_ITEMS : contains
  MARKETPLACE_PRODUCTS ||--o{ ORDER_ITEMS : ordered
  PROFILES ||--o{ STORAGE_FACILITIES : manages
  STORAGE_FACILITIES ||--o{ STORAGE_AVAILABILITY : publishes
  STORAGE_AVAILABILITY ||--o{ STORAGE_RESERVATIONS : requested
  PROFILES ||--o{ STORAGE_RESERVATIONS : farmer
  PROFILES ||--|| LOGISTICS_PROVIDERS : operates
  LOGISTICS_PROVIDERS ||--o{ LOGISTICS_VEHICLES : registers
  PROFILES ||--o{ TRANSPORTATION_REQUESTS : farmer
  LOGISTICS_PROVIDERS o|--o{ TRANSPORTATION_REQUESTS : serves
  PROFILES ||--o{ VERIFICATION_REQUESTS : submits
  PROFILES ||--o{ AI_CONVERSATIONS : owns
  AI_CONVERSATIONS ||--o{ AI_MESSAGES : contains
```

## Key access assumptions

- Farmer-owned farm/crop/harvest and diagnosis data is private to the owner, with explicitly authorized expert/admin access.
- Public catalogue access is limited to active marketplace products and approved/active service providers/facilities.
- Enquiries, orders, reservations and transport requests are limited to their participants and authorized administrators.
- Verification documents and user uploads remain in private storage and are served only through checked signed access.
- Government summary views are intended to use invoker permissions; validate their actual deployed grants and RLS.
