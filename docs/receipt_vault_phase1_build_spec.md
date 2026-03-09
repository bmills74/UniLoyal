# Receipt Vault Phase 1 Engineering Build Spec

This document is the canonical engineering build spec for Phase 1 of Receipt Vault in this repository. The existing hand-off doc in `docs/receipt_vault_mvp_codex_handoff.md` remains the product-scope authority. If these documents ever conflict, the hand-off doc wins on scope and product intent, while this document wins on implementation detail for the current codebase.

## 1. Current State Analysis

The current app is an Expo Router + Supabase mobile scaffold with:
- working email auth
- protected routing
- camera, image library, and document upload
- receipt list, detail, search, and edit screens
- a manual receipt CRUD model designed around a simple repository

The current mismatch is structural:
- the existing code assumes the user enters receipt metadata up front
- the target product assumes users upload first and metadata arrives asynchronously from OCR
- current UI emphasis is manual entry
- Phase 1 needs observable upload, processing, retrieval, and correction

The app should now pivot from a manual repository to an async receipt vault.

## 2. Target Architecture

Phase 1 is a modular monolith:
- Expo / React Native client
- Supabase Auth for sign-in
- Supabase Postgres as the system of record
- Supabase Storage for original files
- one OCR worker path via a single Supabase Edge Function

Responsibilities:
- client app: authentication, file selection, upload initiation, receipt list/detail/edit/search UI
- database: source of truth for receipt status and extracted fields
- storage: private original receipt files and optional thumbnails
- OCR worker: fetch file, run OCR, parse structured fields, persist results, manage status transitions

## 3. Canonical Data Model

### `profiles`
- `id uuid primary key` matching `auth.users.id`
- `display_name text null`
- `created_at timestamptz default now()`
- `updated_at timestamptz default now()`

### `receipts`
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null`
- `source_type text not null`
- `status text not null default 'uploaded'`
- `retailer_name text null`
- `purchase_at timestamptz null`
- `total_amount numeric null`
- `currency text null`
- `vat_amount numeric null`
- `payment_method text null`
- `raw_text text null`
- `original_file_path text not null`
- `thumbnail_path text null`
- `ocr_provider text null`
- `ocr_confidence numeric null`
- `failure_reason text null`
- `created_at timestamptz default now()`
- `updated_at timestamptz default now()`

Allowed statuses:
- `uploaded`
- `processing`
- `ready`
- `failed`

Allowed state transitions:
- `uploaded -> processing`
- `processing -> ready`
- `processing -> failed`
- `failed -> uploaded` on retry

### Optional Phase 1 tables

`receipt_processing_events`
- useful for OCR debugging and operational visibility
- defer if needed to keep Slice 1 narrow

`receipt_items`
- only add when OCR/provider quality makes item extraction practical
- not required for Phase 1 MVP value

## 4. Naming and Type Rules

Use the same semantic field names in SQL and TypeScript with only casing differences:
- `retailer_name -> retailerName`
- `purchase_at -> purchaseAt`
- `original_file_path -> originalFilePath`
- `ocr_confidence -> ocrConfidence`

Do not reintroduce manual repository fields as core product fields:
- no `category`
- no `notes`
- no `is_favorite`

If later added, they must be explicitly justified as Phase 2+ product features.

## 5. Storage Layout and Security

Bucket:
- private Supabase bucket named `receipts`

Object paths:
- `receipts/{user_id}/{receipt_id}/original.ext`
- `receipts/{user_id}/{receipt_id}/thumbnail.jpg`

Security requirements:
- all receipt rows protected by RLS on `user_id`
- all storage objects protected so users can only access their own receipt paths
- client uses signed URLs or controlled access patterns for viewing originals later

## 6. Application Structure

Target structure for this repository:
- `src/types`: domain entities and input types
- `src/services`: explicit data and platform operations
- `src/hooks`: screen-level state orchestration
- `src/components`: upload form, edit form, list, status badge, detail UI
- `supabase/migrations`: schema, policies, indexes
- `supabase/functions/process-receipt`: OCR worker entry point

Service boundaries:
- receipt service
  - create draft receipt
  - upload original file
  - update original file path
  - fetch list/detail
  - update editable fields
  - retry processing
  - delete receipt
- OCR worker
  - load stored file
  - run one OCR provider
  - persist raw text
  - extract retailer/date/total/VAT/payment method when confidence is acceptable
  - update status and failure reason
- search
  - Phase 1 start: simple query path scoped to current user
  - preferred end state: Postgres-backed text/date/amount/status filtering

## 7. User Flows

### Auth
- user signs up or signs in with email/password
- authenticated users enter the tabbed app shell

### Upload
1. user selects camera, library image, or document
2. client creates a draft `receipts` row with `status='uploaded'`
3. client uploads the original file to deterministic storage path
4. client updates `original_file_path`
5. client triggers the OCR worker
6. user immediately sees the receipt in the vault

### Processing
1. worker receives `receiptId`
2. worker sets receipt to `processing`
3. worker reads the original from storage
4. worker runs OCR
5. worker stores `raw_text`
6. worker stores extracted fields
7. worker sets `ready` or `failed`

### Detail
- shows status first
- shows retailer/date/amount even when null
- shows failure reason when present
- shows raw OCR text
- provides edit action
- provides retry action for failed processing

### Edit
- edits only user-correctable extracted fields
- does not re-upload or replace the original file in Phase 1

### Search
- search across retailer, OCR text, status, date, amount
- current code may start with local filtering, but target Phase 1 architecture is database-backed search scoped to the signed-in user

## 8. Error and Recovery Model

Upload failure:
- do not leave a broken receipt row pointing at a missing file
- delete the draft row if file upload fails in Slice 1

OCR failure:
- receipt remains visible in the vault
- status becomes `failed`
- `failure_reason` is shown to the user
- user can retry processing

Partial extraction:
- null fields are acceptable
- raw OCR text is preserved
- user can correct extracted fields manually

## 9. Delivery Sequence

### Slice 1
- add this engineering build spec
- add Supabase migration scaffold
- replace manual receipt model with vault model
- switch upload flow to upload-first async processing model
- make list/detail/edit status-driven

### Slice 2
- implement `process-receipt` worker
- move status through `processing -> ready|failed`
- persist raw OCR text and structured fields
- initial OCR provider path uses OpenAI vision for image receipts
- PDFs remain stored and visible, but may fail with a clear reason until a PDF-capable OCR path is added

### Slice 3
- refine detail/edit UX around extracted fields
- add signed original preview/open behavior

### Slice 4
- move search from client filtering to Postgres-backed querying
- improve vault sorting and filters

### Slice 5
- add better failure diagnostics
- add optional thumbnail generation
- add duplicate detection if worthwhile

## 10. Non-Goals

Do not implement in Phase 1:
- loyalty features
- retailer integrations
- email receipt ingestion
- bank integrations
- cloud drive ingestion
- analytics dashboards
- microservices or event-bus architecture
- semantic or vector search

## 11. Acceptance Criteria

Document-level:
- another engineer can implement Phase 1 from this repo without filling in architecture gaps
- the manual repository model is clearly superseded

Slice 1:
- app boots and auth still works
- upload no longer requires manual merchant/date/amount entry
- uploaded receipts persist with `status='uploaded'`
- original files use deterministic receipt-id-based storage paths
- list/detail/edit can render receipts with null extracted fields

Slice 2:
- processing updates receipt status visibly
- OCR raw text is stored on the receipt
- extracted retailer/date/total are stored on the receipt
- failures remain visible and retryable

## 12. Default Decisions

Defaults chosen for this codebase:
- one OCR worker path only
- OpenAI is the initial OCR provider for image receipts
- one OCR provider only in Phase 1
- no `receipt_items` table in Slice 1
- no `receipt_processing_events` table in Slice 1 unless debugging demands it
- no advanced search infrastructure in Phase 1
