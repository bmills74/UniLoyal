# Receipt Vault MVP — Codex Handoff Architecture Document

## 1. Project Intent

Build **Phase 1** of a consumer-first **Receipt Vault** app.

The immediate goal is **not** to build a loyalty platform, retailer integrations, or email ingestion. The goal is to deliver a focused MVP that proves one core user outcome:

> A user can upload a receipt, have it processed with OCR, and later find it quickly in a clean searchable vault.

This project should be treated as a **product-first MVP**, not a platform build.

---

## 2. Product Scope for Phase 1

### In scope
- User authentication
- Receipt upload from mobile device
- Image/PDF storage
- OCR processing of uploaded receipts
- Extraction of basic structured fields
- Receipt list screen
- Receipt detail screen
- Basic search/filtering over uploaded receipts
- Manual correction/editing of extracted receipt fields
- Processing/error states

### Explicitly out of scope for Phase 1
- Email receipt ingestion
- Gmail / Outlook integration
- Loyalty cards / loyalty wallet
- Universal QR or barcode identity
- Retailer portal
- POS integrations
- Voucher or rewards engine
- Bank integrations
- Cloud-drive integrations (Google Drive / OneDrive / iCloud / Dropbox)
- Microservices / event-bus architecture
- Complex analytics dashboards

These may be mentioned in comments or roadmap notes, but **must not shape Phase 1 implementation decisions**.

---

## 3. Product Outcome We Are Optimising For

The product’s “magic moment” is:

1. User uploads a receipt.
2. The app extracts enough data to make it useful.
3. The receipt appears in the vault.
4. The user can later retrieve it quickly.

The MVP succeeds if users can reliably answer questions like:
- “Where is my receipt?”
- “When did I buy this?”
- “How much was it?”
- “Which store was it from?”

Phase 1 does **not** need perfect item-level parsing. If we reliably extract:
- retailer
- purchase date
- total amount

then the product already has value.

---

## 4. Recommended Tech Stack

The project has already started with **Supabase**, so Phase 1 should lean into that.

### Frontend
- **React Native with Expo**
- TypeScript
- Expo Router (preferred)
- React Query / TanStack Query for server-state fetching
- React Hook Form + Zod for forms/validation

### Backend / Platform
- **Supabase**
  - Supabase Auth
  - Supabase Postgres
  - Supabase Storage
  - Supabase Edge Functions only where actually useful
- Keep backend logic simple and close to the data model

### OCR / Parsing
Use a staged approach:
- Initial OCR provider: one simple provider only
- Parsed output persisted back into Supabase
- Parsing may be implemented either:
  - in a Supabase Edge Function, or
  - in a small external worker service if needed

Recommended principle:
- OCR first
- Then lightweight structured parsing
- Do not over-engineer AI orchestration in Phase 1

### Search
- Start with **Postgres full-text / indexed query strategy**
- Do not introduce Elasticsearch / OpenSearch / vector search for Phase 1

### State / Architecture Style
- **Modular monolith**, not microservices
- Keep implementation simple, explicit, and easy to reason about

---

## 5. Architectural Principles

1. **Product-first over platform-first**
   - Build only what improves upload → process → retrieve.

2. **Single source of truth in Postgres**
   - Supabase Postgres is the system of record.

3. **Keep original files**
   - Store original uploaded receipt images/PDFs in Supabase Storage.

4. **Structured metadata matters more than perfect parsing**
   - Basic accuracy on retailer/date/total is more important than trying to infer everything.

5. **Processing must be observable**
   - Users should see clear statuses such as processing, ready, failed.

6. **Support correction**
   - Users must be able to edit extracted fields.

7. **Build for later expansion, but do not build later features now**
   - Email ingestion can be a roadmap direction, not a current dependency.

---

## 6. High-Level System Architecture

### Client App
React Native / Expo mobile app responsible for:
- authentication
- selecting/scanning/uploading receipts
- listing receipts
- viewing receipt details
- editing extracted fields
- searching/filtering receipts

### Supabase Storage
Stores original uploaded files:
- images
- PDFs

### Supabase Database
Stores:
- users
- receipt metadata
- parsed fields
- processing state
- OCR raw text
- optional line items

### OCR / Parsing Worker
Triggered after upload.
Responsibilities:
- retrieve file
- run OCR
- extract structured fields
- write results back to database
- mark processing status

This may begin as a single Edge Function or single worker service.

### Search Layer
Use the database directly.
Search should work across:
- retailer name
- total amount
- purchase date
- raw OCR text
- item descriptions if present

---

## 7. Proposed Data Model

Keep the model compact and practical.

### `profiles`
User profile metadata if needed beyond auth.

Suggested fields:
- `id` UUID PK (matches Supabase auth user id)
- `display_name` text nullable
- `created_at` timestamptz default now()
- `updated_at` timestamptz default now()

### `receipts`
Core receipt record.

Suggested fields:
- `id` UUID PK
- `user_id` UUID not null
- `source_type` text not null default `'upload'`
- `status` text not null  -- `uploaded | processing | ready | failed`
- `retailer_name` text nullable
- `purchase_at` timestamptz nullable
- `total_amount` numeric nullable
- `currency` text nullable
- `vat_amount` numeric nullable
- `payment_method` text nullable
- `raw_text` text nullable
- `original_file_path` text not null
- `thumbnail_path` text nullable
- `ocr_provider` text nullable
- `ocr_confidence` numeric nullable
- `failure_reason` text nullable
- `created_at` timestamptz default now()
- `updated_at` timestamptz default now()

### `receipt_items`
Optional in Phase 1. Include table now only if easy.

Suggested fields:
- `id` UUID PK
- `receipt_id` UUID not null
- `description` text not null
- `quantity` numeric nullable
- `unit_price` numeric nullable
- `total_price` numeric nullable
- `created_at` timestamptz default now()

### `receipt_processing_events` (optional but useful)
Useful for debugging OCR/parsing.

Suggested fields:
- `id` UUID PK
- `receipt_id` UUID not null
- `event_type` text not null
- `payload_json` jsonb nullable
- `created_at` timestamptz default now()

### Notes
- Do not create a prematurely generic “documents” table.
- Do not create loyalty-related tables yet.
- Do not model future integrations yet.

---

## 8. Storage Structure

Use a simple, deterministic storage layout.

Suggested pattern:
- `receipts/{user_id}/{receipt_id}/original.ext`
- `receipts/{user_id}/{receipt_id}/thumbnail.jpg`

Requirements:
- private bucket
- row-level security aligned to authenticated user
- app only exposes signed URLs or controlled access patterns

---

## 9. Receipt Upload Flow

### Flow
1. User selects or scans a receipt.
2. App uploads file to Supabase Storage.
3. App creates a `receipts` row with status `uploaded`.
4. OCR/parsing job is triggered.
5. Status becomes `processing`.
6. OCR raw text is saved.
7. Structured fields are extracted and saved.
8. Status becomes `ready` or `failed`.
9. App refreshes and shows updated result.

### UX requirements
- User must see upload progress where possible.
- User must see processing state.
- Failures must be recoverable.
- Do not block the UI while processing.

---

## 10. OCR / Parsing Strategy

### Phase 1 parsing target
Extract only:
- retailer name
- purchase date/time if available
- total amount
- VAT if clearly available
- line items only where confidence is sufficient

### Important rules
- Prefer confidence and reliability over completeness.
- It is acceptable to leave fields null.
- Never invent values.
- If uncertain, preserve raw OCR text and allow user correction.

### Recommended implementation shape
- `run_ocr(file)`
- `extract_receipt_fields(raw_text)`
- `update_receipt_with_result(receipt_id, parsed_result)`

This can be implemented in one service/module first.

---

## 11. Search Requirements

The search experience is central to product value.

Users should be able to search by:
- retailer
- date
- amount
- keywords from OCR text
- item text if available

### Phase 1 search approach
- basic text search over `retailer_name` and `raw_text`
- optional exact/near amount filters
- date sorting newest first

### Do not build yet
- semantic search
- AI chat search
- recommendation engine

---

## 12. Screens to Build in Phase 1

### 1. Auth / Onboarding
- sign in / sign up
- minimal profile setup

### 2. Home / Receipt Vault
- recent receipts
- upload CTA
- search bar
- status indicators

### 3. Upload / Scan Receipt
- choose image/PDF
- camera capture if implemented
- submit upload

### 4. Receipt Detail
- retailer
- date
- total
- raw text section (optional collapsed)
- original file preview/open
- edit action

### 5. Edit Receipt
- edit extracted fields
- save corrections

### 6. Search / Filter View
- text search
- filter by status/date if useful

---

## 13. API / Service Responsibilities

Even if implemented mostly through Supabase client access, responsibilities should stay clear.

### Receipt module responsibilities
- create receipt record
- update status
- fetch receipt list
- fetch receipt detail
- update editable fields
- trigger OCR processing

### OCR module responsibilities
- retrieve file from storage
- run OCR provider
- parse response
- persist output
- handle failures

### Search module responsibilities
- query receipts for current user
- apply text/date/status filters

---

## 14. Security / Privacy Requirements

Phase 1 handles potentially sensitive purchase data.

Minimum requirements:
- all receipt files stored in private storage
- all receipt rows protected with RLS by `user_id`
- no cross-user access
- secrets stored securely, never in client app
- avoid logging full sensitive payloads unnecessarily

Product messaging should be privacy-conscious, but implementation should stay simple and correct.

---

## 15. Non-Functional Requirements

### Performance
- receipt list should feel fast
- upload should be resilient on mobile networks
- search should return quickly for small/medium datasets

### Reliability
- OCR failures should not corrupt receipt records
- retries should be possible

### Observability
- processing failures should be diagnosable
- status transitions should be visible in DB/logs

### Maintainability
- clear module boundaries
- avoid unnecessary abstraction
- prefer explicit code over “framework magic”

---

## 16. Suggested Build Sequence

### Stage 1 — Foundation
- Supabase auth wiring
- core navigation/screens
- receipt table + storage bucket
- upload flow end-to-end

### Stage 2 — OCR pipeline
- trigger processing after upload
- write raw OCR text back to receipt
- persist status transitions

### Stage 3 — Structured extraction
- parse retailer/date/total
- render extracted fields in detail screen
- add manual edit capability

### Stage 4 — Vault UX
- receipt list
- empty/loading/error states
- search/filter

### Stage 5 — Hardening
- better failure handling
- duplicate detection (basic)
- thumbnail generation if worthwhile
- polishing UX

---

## 17. Phase 2 Direction (Mention Only, Do Not Implement Now)

Possible future additions after Phase 1 validation:
- Gmail / Outlook receipt ingestion
- richer item extraction
- warranty detection and reminders
- returns window tracking
- analytics / spend summaries
- loyalty wallet features later if still strategically justified

Phase 2 should only begin after Phase 1 proves users value upload + OCR + retrieval.

---

## 18. Codex Delivery Expectations

Codex should optimise for:
- simple, production-sensible structure
- incremental delivery
- minimal moving parts
- mobile-first UX
- maintainable TypeScript code
- pragmatic use of Supabase

Codex should avoid:
- speculative abstractions
- premature future-proofing
- microservices
- loyalty architecture
- retailer integration design
- adding broad platform concepts unrelated to receipt upload/OCR/retrieval

---

## 19. Definition of Done for Phase 1

Phase 1 is complete when:
- a user can sign in
- upload a receipt image or PDF
- the system stores the original file
- OCR runs asynchronously
- extracted data is written back to the receipt
- the receipt appears in a searchable vault
- the user can open the receipt and correct the extracted fields
- failed processing is visible and recoverable

That is the MVP.

Anything beyond that is a later phase.

