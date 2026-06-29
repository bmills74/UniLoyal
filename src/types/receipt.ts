export type ReceiptSourceType =
  | "camera"
  | "image_picker"
  | "document_picker"
  | "upload";

export type ReceiptStatus =
  | "uploaded"
  | "processing"
  | "ready"
  | "incomplete"
  | "duplicate"
  | "failed";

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
  category: string | null;
  rawText: string | null;
  originalFilePath: string;
  thumbnailPath: string | null;
  ocrProvider: string | null;
  ocrConfidence: number | null;
  completionConfidence: number | null;
  completionReason: string | null;
  duplicateOfReceiptId: string | null;
  duplicateReason: string | null;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReceiptPage = {
  id: string;
  receiptId: string;
  userId: string;
  pageNumber: number | null;
  sourceType: ReceiptSourceType;
  originalFilePath: string;
  thumbnailPath: string | null;
  rawText: string | null;
  ocrConfidence: number | null;
  isFragment: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ReceiptItem = {
  id: string;
  receiptId: string;
  userId: string;
  description: string;
  normalizedName: string;
  sizeLabel: string | null;
  sizeValue: number | null;
  sizeUnit: string | null;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  pricePerUnit: number | null;
  priceUnit: string | null;
  currency: string | null;
  position: number | null;
  confidence: number | null;
  createdAt: string;
};

export type ReceiptUploadInput = {
  pages: Array<{
    sourceType: ReceiptSourceType;
    file: ReceiptFileInput;
  }>;
};

export type ReceiptUpdateInput = {
  retailerName: string | null;
  purchaseAt: string | null;
  totalAmount: number | null;
  currency: string | null;
  vatAmount: number | null;
  paymentMethod: string | null;
  category: string | null;
};
