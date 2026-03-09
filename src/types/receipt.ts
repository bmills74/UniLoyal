export type ReceiptSourceType =
  | "camera"
  | "image_picker"
  | "document_picker"
  | "upload";

export type ReceiptStatus = "uploaded" | "processing" | "ready" | "failed";

export type ReceiptFileInput = {
  uri: string;
  name: string;
  mimeType: string;
};

export type Receipt = {
  id: string;
  userId: string;
  sourceType: ReceiptSourceType;
  status: ReceiptStatus;
  retailerName: string | null;
  purchaseAt: string | null;
  totalAmount: number | null;
  currency: string | null;
  vatAmount: number | null;
  paymentMethod: string | null;
  rawText: string | null;
  originalFilePath: string;
  thumbnailPath: string | null;
  ocrProvider: string | null;
  ocrConfidence: number | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReceiptUploadInput = {
  sourceType: ReceiptSourceType;
  file: ReceiptFileInput;
};

export type ReceiptUpdateInput = {
  retailerName: string | null;
  purchaseAt: string | null;
  totalAmount: number | null;
  currency: string | null;
  vatAmount: number | null;
  paymentMethod: string | null;
};
