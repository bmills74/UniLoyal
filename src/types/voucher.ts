import { ReceiptFileInput, ReceiptSourceType } from "@/src/types/receipt";

export type VoucherStatus =
  | "active"
  | "needs_review"
  | "redeemed"
  | "expired"
  | "archived";

export type VoucherOfferType =
  | "money_off"
  | "points"
  | "product_offer"
  | "unknown";

export type Voucher = {
  id: string;
  userId: string;
  sourceType: ReceiptSourceType;
  status: VoucherStatus;
  storeName: string | null;
  offerTitle: string | null;
  offerType: VoucherOfferType;
  valueAmount: number | null;
  pointsAmount: number | null;
  barcodeValue: string | null;
  barcodeFormat: string | null;
  validFrom: string | null;
  expiresAt: string | null;
  termsText: string | null;
  rawText: string | null;
  originalFilePath: string;
  thumbnailPath: string | null;
  redeemedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type VoucherCreateInput = {
  sourceType: ReceiptSourceType;
  file: ReceiptFileInput;
  storeName: string | null;
  offerTitle: string | null;
  offerType: VoucherOfferType;
  valueAmount: number | null;
  pointsAmount: number | null;
  barcodeValue: string | null;
  expiresAt: string | null;
  termsText: string | null;
};

export type VoucherUpdateInput = Pick<
  VoucherCreateInput,
  | "storeName"
  | "offerTitle"
  | "offerType"
  | "valueAmount"
  | "pointsAmount"
  | "barcodeValue"
  | "expiresAt"
  | "termsText"
>;
