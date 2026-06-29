import { ReceiptSourceType } from "@/src/types/receipt";

export type CaptureBatchStatus =
  | "uploading"
  | "queued"
  | "processing"
  | "completed"
  | "needs_review"
  | "failed";

export type CaptureAssetStatus =
  | "uploaded"
  | "queued"
  | "processing"
  | "grouped"
  | "failed";

export type CaptureBatch = {
  id: string;
  userId: string;
  sourceType: ReceiptSourceType;
  status: CaptureBatchStatus;
  assetCount: number;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CaptureAsset = {
  id: string;
  batchId: string;
  userId: string;
  originalFilePath: string;
  thumbnailPath: string | null;
  rawText: string | null;
  ocrConfidence: number | null;
  processingStatus: CaptureAssetStatus;
  receiptId: string | null;
  positionHint: number | null;
  createdAt: string;
  updatedAt: string;
};
