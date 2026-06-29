function sanitizePathSegment(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, "-");
}

export function getFileExtension(fileName: string) {
  const match = fileName.match(/\.([a-zA-Z0-9]+)$/);

  if (!match) {
    return "bin";
  }

  return match[1].toLowerCase();
}

export function buildOriginalReceiptPath(
  userId: string,
  receiptId: string,
  fileName: string,
) {
  const safeUserId = sanitizePathSegment(userId);
  const safeReceiptId = sanitizePathSegment(receiptId);
  const extension = getFileExtension(fileName);

  return `receipts/${safeUserId}/${safeReceiptId}/original.${extension}`;
}

export function buildReceiptPageOriginalPath(
  userId: string,
  receiptId: string,
  pageId: string,
  fileName: string,
) {
  const safeUserId = sanitizePathSegment(userId);
  const safeReceiptId = sanitizePathSegment(receiptId);
  const safePageId = sanitizePathSegment(pageId);
  const extension = getFileExtension(fileName);

  return `receipts/${safeUserId}/${safeReceiptId}/pages/${safePageId}.${extension}`;
}

export function buildCaptureAssetOriginalPath(
  userId: string,
  batchId: string,
  assetId: string,
  fileName: string,
) {
  const safeUserId = sanitizePathSegment(userId);
  const safeBatchId = sanitizePathSegment(batchId);
  const safeAssetId = sanitizePathSegment(assetId);
  const extension = getFileExtension(fileName);

  return `receipts/${safeUserId}/batches/${safeBatchId}/assets/${safeAssetId}.${extension}`;
}

export function buildThumbnailPath(userId: string, receiptId: string) {
  const safeUserId = sanitizePathSegment(userId);
  const safeReceiptId = sanitizePathSegment(receiptId);

  return `receipts/${safeUserId}/${safeReceiptId}/thumbnail.jpg`;
}

export function buildVoucherOriginalPath(
  userId: string,
  voucherId: string,
  fileName: string,
) {
  const safeUserId = sanitizePathSegment(userId);
  const safeVoucherId = sanitizePathSegment(voucherId);
  const extension = getFileExtension(fileName);

  return `receipts/${safeUserId}/vouchers/${safeVoucherId}/original.${extension}`;
}
