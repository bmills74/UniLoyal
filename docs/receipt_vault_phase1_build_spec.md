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
- `completion_confidence numeric null`
- `completion_reason text null`
- `duplicate_of_receipt_id uuid null`
- `duplicate_reason text null`
- `failure_reason text null`
- `created_at timestamptz default now()`
- `updated_at timestamptz default now()`

Allowed statuses:
- `uploaded`
- `processing`
- `ready`
- `incomplete`
- `duplicate`
- `failed`

Allowed state transitions:
- `uploaded -> processing`
- `processing -> ready`
- `processing -> incomplete`
- `processing -> duplicate`
- `processing -> failed`
- `incomplete -> processing`
- `failed -> uploaded` on retry

### `receipt_pages`
- `id uuid primary key default gen_random_uuid()`
- `receipt_id uuid not null`
- `user_id uuid not null`
- `page_number integer null`
- `source_type text not null`
- `original_file_path text not null`
- `thumbnail_path text null`
- `raw_text text null`
- `ocr_confidence numeric null`
- `is_fragment boolean not null default false`
- `created_at timestamptz default now()`
- `updated_at timestamptz default now()`

Each logical receipt owns one or more page records. `receipts` stores the assembled view used for search and retrieval, while `receipt_pages` stores per-image OCR and ordering.

### Additional Phase 1 tables

`capture_batches`
- `id uuid primary key default gen_random_uuid()`
- `user_id uuid not null`
- `source_type text not null`
- `status text not null`
- `asset_count integer not null`
- `created_at timestamptz default now()`
- `updated_at timestamptz default now()`

`capture_assets`
- `id uuid primary key default gen_random_uuid()`
- `batch_id uuid not null`
- `user_id uuid not null`
- `original_file_path text not null`
- `thumbnail_path text null`
- `raw_text text null`
- `ocr_confidence numeric null`
- `processing_status text not null`
- `receipt_id uuid null`
- `position_hint integer null`
- `created_at timestamptz default now()`
- `updated_at timestamptz default now()`

`capture_batches` and `capture_assets` support fast multi-photo ingestion. They stage uploaded images before the grouping worker turns them into logical receipts.

`receipt_processing_events`
- useful for OCR debugging and operational visibility
- defer if needed to keep Slice 1 narrow

`receipt_items`
- `id uuid primary key default gen_random_uuid()`
- `receipt_id uuid not null`
- `user_id uuid not null`
- `description text not null`
- `normalized_name text not null`
- `quantity numeric null`
- `unit_price numeric null`
- `line_total numeric null`
- `currency text null`
- `position integer null`
- `confidence numeric null`
- `created_at timestamptz default now()`

`receipt_items` stores per-line extracted purchases when OCR quality is strong enough. It is the foundation for item history, price comparisons, and shopping highlights.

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
  - add receipt page
  - upload original page file
  - update receipt-level primary preview path only if needed
  - fetch list/detail
  - update editable fields
  - retry processing
  - delete receipt
- capture service responsibilities within the current implementation
  - create ingestion batch
  - upload many assets quickly
  - queue one batch into batch processing
  - preserve staged assets for OCR and grouping
- batch worker
  - OCR each staged asset independently
  - persist asset-level raw text and OCR confidence
  - group staged assets into logical receipts using conservative continuation signals
  - create `receipts`, `receipt_pages`, and `receipt_items` from grouped assets
  - leave failed assets visible at the batch level rather than silently discarding them
- OCR worker
  - load one or more stored page files
  - run OCR per page
  - persist page-level raw text
  - assemble merged receipt text in page order
  - extract retailer/date/total/VAT/payment method when confidence is acceptable
  - extract line items when confidence is sufficient and store them in `receipt_items`
  - set `incomplete` when receipt fragments are valid but not confidently complete
  - update status and failure reason
- auto-match
  - only compare against the same user’s `incomplete` receipts
  - use overlapping OCR rows plus supporting signals
  - auto-merge only on high confidence
  - leave ambiguous matches for later review rather than merging silently
- search
  - Phase 1 start: simple query path scoped to current user
  - preferred end state: Postgres-backed text/date/amount/status filtering

## 7. User Flows

### Auth
- user signs up or signs in with email/password
- authenticated users enter the tabbed app shell

### Upload
1. user starts a capture batch
2. client creates a `capture_batches` row
3. client uploads one or more assets to deterministic batch storage paths
4. client creates `capture_assets` rows for each uploaded file
5. current interim implementation queues each uploaded asset as its own receipt-processing job
6. later grouping work will merge related assets into logical receipts automatically
7. user immediately sees queued receipts in the vault

### Processing
1. worker receives `receiptId`
2. worker sets receipt to `processing`
3. worker reads all page files in page order
4. worker runs OCR per page
5. worker stores page-level `raw_text`
6. worker assembles merged receipt text
7. worker stores extracted fields on the parent receipt
8. worker sets `ready`, `incomplete`, or `failed`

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

Duplicate detection:
- duplicate checks happen after OCR/extraction, not before upload
- status becomes `duplicate`
- `duplicate_of_receipt_id` points to the earlier matching receipt when available
- `duplicate_reason` explains why the system marked it as a duplicate
- duplicate receipts remain visible for inspection or deletion, but they should not appear as normal successful captures

Partial extraction:
- null fields are acceptable
- raw OCR text is preserved
- user can correct extracted fields manually

Incomplete assembly:
- receipt remains visible in the vault
- status becomes `incomplete`
- `completion_reason` explains why more pages may be needed
- user can add more pages later or retry processing

Auto-match:
- only acts on later uploads against the same user’s incomplete receipts
- overlap alone is not enough to merge
- require multiple supporting signals before automatic attachment
- ambiguous candidates remain unmerged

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
- add duplicate detection and duplicate-state UX

### Slice 6
- add `receipt_pages` and explicit multi-page capture
- add `incomplete` receipt state and completion heuristics

### Slice 7
- add conservative auto-match for later fragment uploads
- add batch upload once page-based assembly is stable

### Slice 8
- add `receipt_items`
- persist line-item OCR where confidence is good enough
- start exposing extracted items in receipt detail

### Slice 9
- add `capture_batches` and `capture_assets`
- switch add flow to batch-first ingestion
- queue many photos/documents into processing with one submit action
- defer auto-grouping to the next worker slice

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

Next schema slice:
- one logical receipt can own many page images
- receipt status supports `incomplete`
- page-level OCR can be stored independently of assembled receipt-level OCR

## 12. Default Decisions

Defaults chosen for this codebase:
- one OCR worker path only
- OpenAI is the initial OCR provider for image receipts
- one OCR provider only in Phase 1
- `receipt_pages` is the page-level storage model; do not create a generic `assets` table
- auto-match is a recovery path for incomplete receipts, not the primary ingestion path
- no `receipt_items` table in Slice 1
- no `receipt_processing_events` table in Slice 1 unless debugging demands it
- no advanced search infrastructure in Phase 1
