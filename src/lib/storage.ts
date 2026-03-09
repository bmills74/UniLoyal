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

export function buildThumbnailPath(userId: string, receiptId: string) {
  const safeUserId = sanitizePathSegment(userId);
  const safeReceiptId = sanitizePathSegment(receiptId);

  return `receipts/${safeUserId}/${safeReceiptId}/thumbnail.jpg`;
}
