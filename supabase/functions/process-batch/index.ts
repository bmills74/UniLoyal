import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const openAiApiKey = Deno.env.get("OPENAI_API_KEY");
const openAiModel = Deno.env.get("OPENAI_OCR_MODEL") ?? "gpt-4.1-mini";
const ocrConcurrency = Math.max(1, Math.min(Number(Deno.env.get("BATCH_OCR_CONCURRENCY") ?? "8"), 8));

const supportedImageMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const supportedPdfMimeTypes = new Set(["application/pdf"]);

type BatchRow = {
  id: string;
  user_id: string;
  source_type: "camera" | "image_picker" | "document_picker" | "upload";
  status: "uploading" | "queued" | "processing" | "completed" | "needs_review" | "failed";
  asset_count: number;
  failure_reason?: string | null;
};

type CaptureAssetRow = {
  id: string;
  batch_id: string;
  user_id: string;
  original_file_path: string;
  processing_status: "uploaded" | "queued" | "processing" | "grouped" | "failed";
  position_hint: number | null;
};

type ReceiptRow = {
  id: string;
  duplicate_of_receipt_id: string | null;
  retailer_name: string | null;
  purchase_at: string | null;
  total_amount: number | null;
  currency: string | null;
  raw_text: string | null;
};

type OcrItemResult = {
  description: string;
  normalized_name: string;
  size_label: string | null;
  size_value: number | null;
  size_unit: string | null;
  quantity: number | null;
  unit_price: number | null;
  line_total: number | null;
  price_per_unit: number | null;
  price_unit: string | null;
  confidence: number | null;
};

type OcrAssetResult = {
  asset: CaptureAssetRow;
  raw_text: string;
  retailer_name: string | null;
  purchase_at: string | null;
  total_amount: number | null;
  currency: string | null;
  vat_amount: number | null;
  payment_method: string | null;
  ocr_confidence: number | null;
  items: OcrItemResult[];
  hasTotal: boolean;
  hasPayment: boolean;
  hasFooter: boolean;
};

type GroupSummary = {
  rawText: string;
  retailerName: string | null;
  purchaseAt: string | null;
  totalAmount: number | null;
  currency: string | null;
  completion: ReturnType<typeof detectCompletion>;
  structuredFieldsUsable: boolean;
};

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function mapWithConcurrency<TInput, TOutput>(
  values: TInput[],
  concurrency: number,
  mapper: (value: TInput, index: number) => Promise<TOutput>,
) {
  const results = new Array<TOutput>(values.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < values.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(values[currentIndex], currentIndex);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, values.length) }, () => worker()),
  );

  return results;
}

function getSupabaseAdminClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing Supabase service configuration for process-batch.");
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey);
}

function normalizeText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeNumber(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);

    if (Number.isFinite(parsed)) {
      return parsed;
    }

    const sanitized = value.replace(/[^0-9.,-]/g, "").replace(/,(?=\d{3}\b)/g, "");
    const normalized =
      sanitized.includes(",") && !sanitized.includes(".")
        ? sanitized.replace(",", ".")
        : sanitized.replace(/,/g, "");
    const reparsed = Number(normalized);

    if (Number.isFinite(reparsed)) {
      return reparsed;
    }
  }

  return null;
}

function normalizeDate(value: unknown) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

function normalizeRetailer(value: string | null) {
  if (!value) {
    return "";
  }

  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeCurrency(value: string | null) {
  const normalized = value?.trim().toUpperCase() ?? null;

  switch (normalized) {
    case "$":
    case "US$":
      return "USD";
    case "£":
      return "GBP";
    case "€":
      return "EUR";
    default:
      return normalized;
  }
}

function normalizeItemName(value: string | null) {
  if (!value) {
    return "";
  }

  return value
    .toLowerCase()
    .replace(/\b\d+(\.\d+)?\s?(x|kg|g|ml|l|pack|pk)\b/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSizeLabel(description: string | null) {
  if (!description) {
    return null;
  }

  const match = description.match(
    /\b(\d+(?:\.\d+)?)\s?(kg|g|mg|l|ml|cl|oz|lb|pk|pack|ct|x\d+)\b/i,
  );

  if (!match) {
    return null;
  }

  return `${match[1]}${match[2]}`.toLowerCase().replace("pack", "pk");
}

function normalizeSizeUnit(value: string | null) {
  if (!value) {
    return null;
  }

  return value
    .toLowerCase()
    .replace(/litres?|liters?/g, "l")
    .replace(/grams?/g, "g")
    .replace(/kilograms?/g, "kg")
    .replace(/millilitres?|milliliters?/g, "ml")
    .replace(/centilitres?|centiliters?/g, "cl")
    .replace(/packs?/g, "pk")
    .replace(/counts?/g, "ct")
    .trim();
}

function parseSizeMeasurement(sizeLabel: string | null) {
  if (!sizeLabel) {
    return {
      size_value: null,
      size_unit: null,
    };
  }

  const normalized = sizeLabel.toLowerCase().replace(/\s+/g, "");
  const match = normalized.match(/^(\d+(?:\.\d+)?)(kg|g|mg|l|ml|cl|oz|lb|pk|ct|bt)$/);

  if (!match) {
    return {
      size_value: null,
      size_unit: null,
    };
  }

  return {
    size_value: Number(match[1]),
    size_unit: normalizeSizeUnit(match[2]),
  };
}

function derivePricePerUnit(input: {
  size_value: number | null;
  size_unit: string | null;
  quantity: number | null;
  line_total: number | null;
  unit_price: number | null;
}) {
  const quantity = input.quantity && input.quantity > 0 ? input.quantity : 1;
  const basePrice = input.line_total ?? input.unit_price;

  if (basePrice === null || input.size_value === null || !input.size_unit) {
    return {
      price_per_unit: null,
      price_unit: null,
    };
  }

  const totalSize = input.size_value * quantity;

  if (totalSize <= 0) {
    return {
      price_per_unit: null,
      price_unit: null,
    };
  }

  switch (input.size_unit) {
    case "g":
      return { price_per_unit: basePrice / (totalSize / 1000), price_unit: "kg" };
    case "kg":
      return { price_per_unit: basePrice / totalSize, price_unit: "kg" };
    case "ml":
      return { price_per_unit: basePrice / (totalSize / 1000), price_unit: "l" };
    case "cl":
      return { price_per_unit: basePrice / (totalSize / 100), price_unit: "l" };
    case "l":
      return { price_per_unit: basePrice / totalSize, price_unit: "l" };
    case "ct":
    case "pk":
    case "bt":
      return { price_per_unit: basePrice / totalSize, price_unit: input.size_unit };
    default:
      return { price_per_unit: null, price_unit: null };
  }
}

function normalizeRawTextLine(line: string) {
  return line
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function countOverlappingLines(left: string | null, right: string | null) {
  if (!left || !right) {
    return 0;
  }

  const toLineSet = (value: string) =>
    new Set(
      value
        .split(/\r?\n/)
        .map(normalizeRawTextLine)
        .filter((line) => line.length >= 6),
    );

  const leftLines = toLineSet(left);
  const rightLines = toLineSet(right);
  let overlap = 0;

  for (const line of leftLines) {
    if (rightLines.has(line)) {
      overlap += 1;
    }
  }

  return overlap;
}

function normalizeOverlapItemName(value: string | null) {
  return normalizeItemName(value).replace(/\s+/g, " ").trim();
}

function countOverlappingItems(left: OcrItemResult[], right: OcrItemResult[]) {
  if (left.length === 0 || right.length === 0) {
    return 0;
  }

  const remainingRight = [...right];
  let overlap = 0;

  for (const leftItem of left) {
    const leftName = normalizeOverlapItemName(leftItem.normalized_name || leftItem.description);

    if (!leftName) {
      continue;
    }

    const matchIndex = remainingRight.findIndex((rightItem) => {
      const rightName = normalizeOverlapItemName(
        rightItem.normalized_name || rightItem.description,
      );

      if (!rightName || leftName !== rightName) {
        return false;
      }

      const leftAmount = leftItem.line_total ?? leftItem.unit_price;
      const rightAmount = rightItem.line_total ?? rightItem.unit_price;

      if (leftAmount === null || rightAmount === null) {
        return true;
      }

      return Math.abs(leftAmount - rightAmount) < 0.01;
    });

    if (matchIndex >= 0) {
      overlap += 1;
      remainingRight.splice(matchIndex, 1);
    }
  }

  return overlap;
}

function itemsLookEquivalent(leftItem: OcrItemResult, rightItem: OcrItemResult) {
  const leftName = normalizeOverlapItemName(leftItem.normalized_name || leftItem.description);
  const rightName = normalizeOverlapItemName(rightItem.normalized_name || rightItem.description);

  if (!leftName || !rightName || leftName !== rightName) {
    return false;
  }

  const leftAmount = leftItem.line_total ?? leftItem.unit_price;
  const rightAmount = rightItem.line_total ?? rightItem.unit_price;

  if (leftAmount !== null && rightAmount !== null && Math.abs(leftAmount - rightAmount) >= 0.01) {
    return false;
  }

  return true;
}

function findTrailingItemOverlap(leftItems: OcrItemResult[], rightItems: OcrItemResult[]) {
  const maxOverlap = Math.min(leftItems.length, rightItems.length);

  for (let overlapLength = maxOverlap; overlapLength >= 1; overlapLength -= 1) {
    let matches = true;

    for (let index = 0; index < overlapLength; index += 1) {
      const leftItem = leftItems[leftItems.length - overlapLength + index];
      const rightItem = rightItems[index];

      if (!itemsLookEquivalent(leftItem, rightItem)) {
        matches = false;
        break;
      }
    }

    if (matches) {
      return overlapLength;
    }
  }

  return 0;
}

function mergeGroupItems(group: OcrAssetResult[], fallbackCurrency: string | null) {
  const merged: Array<OcrItemResult & { currency: string | null; position: number | null }> = [];
  let nextItemPosition = 1;

  for (const asset of group) {
    const overlapLength = findTrailingItemOverlap(
      merged,
      asset.items,
    );

    for (const item of asset.items.slice(overlapLength)) {
      merged.push({
        ...item,
        currency: asset.currency ?? fallbackCurrency,
        position: nextItemPosition,
      });
      nextItemPosition += 1;
    }
  }

  return merged;
}

function isSamePurchaseDay(left: string | null, right: string | null) {
  if (!left || !right) {
    return false;
  }

  const leftDate = new Date(left);
  const rightDate = new Date(right);

  if (Number.isNaN(leftDate.getTime()) || Number.isNaN(rightDate.getTime())) {
    return false;
  }

  return (
    leftDate.getUTCFullYear() === rightDate.getUTCFullYear() &&
    leftDate.getUTCMonth() === rightDate.getUTCMonth() &&
    leftDate.getUTCDate() === rightDate.getUTCDate()
  );
}

function extensionToMimeType(path: string) {
  const normalized = path.toLowerCase();

  if (normalized.endsWith(".jpg") || normalized.endsWith(".jpeg")) {
    return "image/jpeg";
  }

  if (normalized.endsWith(".png")) {
    return "image/png";
  }

  if (normalized.endsWith(".webp")) {
    return "image/webp";
  }

  if (normalized.endsWith(".gif")) {
    return "image/gif";
  }

  if (normalized.endsWith(".pdf")) {
    return "application/pdf";
  }

  return "application/octet-stream";
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";

  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary);
}

function detectCompletion(rawText: string) {
  const normalized = rawText.toLowerCase();
  const hasTotal = /\b(total|amount due|grand total|balance due|sum)\b/.test(normalized);
  const hasPayment = /\b(card|cash|visa|mastercard|amex|debit|credit)\b/.test(normalized);
  const hasFooter =
    /\b(thank you|thanks for shopping|vat reg|returns|visit again|receipt)\b/.test(normalized);

  let score = 0;
  if (hasTotal) score += 0.5;
  if (hasPayment) score += 0.3;
  if (hasFooter) score += 0.2;

  if (score >= 0.5) {
    return {
      status: "ready" as const,
      completion_confidence: Math.min(score, 1),
      completion_reason: null,
      hasTotal,
      hasPayment,
      hasFooter,
    };
  }

  return {
    status: "incomplete" as const,
    completion_confidence: score,
    completion_reason:
      "This receipt may continue on another page. Add more pages if the total or closing section is missing.",
    hasTotal,
    hasPayment,
    hasFooter,
  };
}

function extractTotalFromRawText(rawText: string) {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const priorityMatchers = [
    /\bgrand\s*total\b/i,
    /\bamount\s*due\b/i,
    /\bbalance\s*due\b/i,
    /\btotal\s*due\b/i,
    /^\s*total\b/i,
    /^\s*sum\b/i,
    /\b(visa|mastercard|amex|debit|credit|card|cash)\b/i,
  ];
  const excludedMatchers = [
    /\bsub[\s-]*total\b/i,
    /\btax\b/i,
    /\bvat\b/i,
    /\bdiscount\b/i,
    /\bchange\b/i,
  ];

  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const line = lines[index];

    if (excludedMatchers.some((matcher) => matcher.test(line))) {
      continue;
    }

    if (!priorityMatchers.some((matcher) => matcher.test(line))) {
      continue;
    }

    const amounts = [...line.matchAll(/-?(?:\d+[.,])?\d+\.\d{2}\b|-?\d+[.,]\d{2}\b/g)]
      .map((match) => normalizeNumber(match[0]))
      .filter((value): value is number => value !== null && value > 0);

    if (amounts.length > 0) {
      return amounts[amounts.length - 1];
    }
  }

  return null;
}

function hasUsableStructuredFields(result: {
  retailer_name: string | null;
  purchase_at: string | null;
  total_amount: number | null;
  currency: string | null;
}) {
  const fieldCount = [
    result.retailer_name,
    result.purchase_at,
    result.total_amount,
    result.currency,
  ].filter((value) => value !== null).length;

  if (result.total_amount !== null) {
    return true;
  }

  return fieldCount >= 2;
}

function averageConfidence(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function getFirstNonNull<T>(values: Array<T | null>) {
  return values.find((value) => value !== null) ?? null;
}

function normalizeItems(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => {
      if (!item || typeof item !== "object") {
        return null;
      }

      const typedItem = item as Record<string, unknown>;
      const description = normalizeText(typedItem.description);
      const normalizedName =
        normalizeText(typedItem.normalized_name) ?? normalizeItemName(description);
      const sizeLabel = normalizeText(typedItem.size_label) ?? extractSizeLabel(description);
      const parsedSize = parseSizeMeasurement(sizeLabel);
      const sizeValue = normalizeNumber(typedItem.size_value) ?? parsedSize.size_value;
      const sizeUnit = normalizeText(typedItem.size_unit) ?? parsedSize.size_unit;
      const quantity = normalizeNumber(typedItem.quantity);
      const unitPrice = normalizeNumber(typedItem.unit_price);
      const lineTotal = normalizeNumber(typedItem.line_total);
      const derivedPricePerUnit = derivePricePerUnit({
        size_value: sizeValue,
        size_unit: normalizeSizeUnit(sizeUnit),
        quantity,
        line_total: lineTotal,
        unit_price: unitPrice,
      });
      const confidence = normalizeNumber(typedItem.confidence);

      if (!description || !normalizedName || (confidence !== null && confidence < 0.55)) {
        return null;
      }

      return {
        description,
        normalized_name: normalizedName,
        size_label: sizeLabel,
        size_value: sizeValue,
        size_unit: normalizeSizeUnit(sizeUnit),
        quantity,
        unit_price: unitPrice,
        line_total: lineTotal,
        price_per_unit: normalizeNumber(typedItem.price_per_unit) ?? derivedPricePerUnit.price_per_unit,
        price_unit: normalizeText(typedItem.price_unit) ?? derivedPricePerUnit.price_unit,
        confidence,
      } satisfies OcrItemResult;
    })
    .filter((item): item is OcrItemResult => item !== null);
}

function extractOpenAiOutputText(payload: Record<string, unknown>) {
  if (typeof payload.output_text === "string" && payload.output_text.trim()) {
    return payload.output_text;
  }

  const output = Array.isArray(payload.output) ? payload.output : [];

  for (const item of output) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const content = Array.isArray((item as { content?: unknown }).content)
      ? (item as { content: unknown[] }).content
      : [];

    for (const contentItem of content) {
      if (!contentItem || typeof contentItem !== "object") {
        continue;
      }

      const typedContentItem = contentItem as { type?: unknown; text?: unknown };

      if (
        (typedContentItem.type === "output_text" || typedContentItem.type === "text") &&
        typeof typedContentItem.text === "string" &&
        typedContentItem.text.trim()
      ) {
        return typedContentItem.text;
      }
    }
  }

  return "";
}

function getFilenameFromPath(path: string) {
  return path.split("/").pop() || "receipt";
}

function buildOpenAiFileInput(fileBase64: string, mimeType: string, filename: string) {
  if (supportedPdfMimeTypes.has(mimeType)) {
    return {
      type: "input_file",
      filename,
      file_data: `data:${mimeType};base64,${fileBase64}`,
    };
  }

  return {
    type: "input_image",
    image_url: `data:${mimeType};base64,${fileBase64}`,
  };
}

async function runOpenAiReceiptOcr(fileBase64: string, mimeType: string, filename: string) {
  if (!openAiApiKey) {
    throw new Error("OPENAI_API_KEY is not configured for the process-batch function.");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${openAiApiKey}`,
    },
    body: JSON.stringify({
      model: openAiModel,
      input: [
        {
          role: "system",
          content: [
            {
              type: "input_text",
              text:
                "You extract receipt data. Return JSON only. Never invent values. If a field is uncertain, return null. Preserve the visible receipt text in raw_text.",
            },
          ],
        },
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text:
                'Read this receipt file and return a JSON object with these exact keys: raw_text, retailer_name, purchase_at, total_amount, currency, vat_amount, payment_method, ocr_confidence, items. purchase_at should be an ISO 8601 string or null. total_amount and vat_amount should be numbers or null. Treat labels such as Total, Grand Total, Amount Due, Balance Due, Sum, and payment lines such as Visa/Card/Cash as possible total_amount sources. ocr_confidence should be a number between 0 and 1 or null. items should be an array of objects with these exact keys: description, normalized_name, size_label, size_value, size_unit, quantity, unit_price, line_total, price_per_unit, price_unit, confidence. size_label should capture pack size or volume like 375g or 1L when visible. size_value should be a numeric size only. size_unit should be the normalized unit like g, kg, ml, l, pk, ct. price_per_unit should be the normalized numeric price per base unit when derivable, and price_unit should be the corresponding unit like kg, l, pk, ct. Return an empty array when line items are not reliable enough to extract.',
            },
            buildOpenAiFileInput(fileBase64, mimeType, filename),
          ],
        },
      ],
      text: {
        format: {
          type: "json_object",
        },
      },
    }),
  });

  const payload = await response.json();

  if (!response.ok) {
    const message =
      typeof payload?.error?.message === "string"
        ? payload.error.message
        : "OpenAI OCR request failed.";
    throw new Error(message);
  }

  const outputText = extractOpenAiOutputText(payload);

  if (!outputText) {
    throw new Error("OpenAI OCR response did not include output_text.");
  }

  let parsed: Record<string, unknown>;

  try {
    parsed = JSON.parse(outputText) as Record<string, unknown>;
  } catch {
    throw new Error("OpenAI OCR response was not valid JSON.");
  }

  const rawText = normalizeText(parsed.raw_text) ?? "";
  const completion = detectCompletion(rawText);

  return {
    raw_text: rawText,
    retailer_name: normalizeText(parsed.retailer_name),
    purchase_at: normalizeDate(parsed.purchase_at),
    total_amount: normalizeNumber(parsed.total_amount),
    currency: normalizeCurrency(normalizeText(parsed.currency)),
    vat_amount: normalizeNumber(parsed.vat_amount),
    payment_method: normalizeText(parsed.payment_method),
    ocr_confidence: normalizeNumber(parsed.ocr_confidence),
    items: normalizeItems(parsed.items),
    hasTotal: completion.hasTotal,
    hasPayment: completion.hasPayment,
    hasFooter: completion.hasFooter,
  } satisfies OcrAssetResult;
}

async function updateBatch(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  batchId: string,
  fields: Record<string, unknown>,
) {
  const { error } = await supabase
    .from("capture_batches")
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq("id", batchId);

  if (error) {
    throw error;
  }
}

async function updateCaptureAsset(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  assetId: string,
  fields: Record<string, unknown>,
) {
  const { error } = await supabase
    .from("capture_assets")
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq("id", assetId);

  if (error) {
    throw error;
  }
}

async function insertReceipt(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  userId: string,
  sourceType: BatchRow["source_type"],
  originalFilePath: string,
) {
  const { data, error } = await supabase
    .from("receipts")
    .insert({
      user_id: userId,
      source_type: sourceType,
      status: "processing",
      original_file_path: originalFilePath,
    })
    .select("id")
    .single();

  if (error) {
    throw error;
  }

  return data.id as string;
}

async function insertReceiptPages(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  userId: string,
  receiptId: string,
  sourceType: BatchRow["source_type"],
  assets: OcrAssetResult[],
) {
  const { error } = await supabase.from("receipt_pages").insert(
    assets.map((asset, index) => ({
      receipt_id: receiptId,
      user_id: userId,
      page_number: index + 1,
      source_type: sourceType,
      original_file_path: asset.asset.original_file_path,
      raw_text: asset.raw_text,
      ocr_confidence: asset.ocr_confidence,
      is_fragment: assets.length > 1,
    })),
  );

  if (error) {
    throw error;
  }
}

async function replaceReceiptItems(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receiptId: string,
  userId: string,
  items: Array<OcrItemResult & { currency: string | null; position: number | null }>,
) {
  const { error: deleteError } = await supabase.from("receipt_items").delete().eq("receipt_id", receiptId);

  if (deleteError) {
    throw deleteError;
  }

  if (items.length === 0) {
    return;
  }

  const { error: insertError } = await supabase.from("receipt_items").insert(
    items.map((item) => ({
      receipt_id: receiptId,
      user_id: userId,
      description: item.description,
      normalized_name: item.normalized_name,
      size_label: item.size_label,
      size_value: item.size_value,
      size_unit: item.size_unit,
      quantity: item.quantity,
      unit_price: item.unit_price,
      line_total: item.line_total,
      price_per_unit: item.price_per_unit,
      price_unit: item.price_unit,
      currency: item.currency,
      position: item.position,
      confidence: item.confidence,
    })),
  );

  if (insertError) {
    throw insertError;
  }
}

async function fetchDuplicateCandidates(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  userId: string,
  excludeReceiptId: string,
) {
  const { data, error } = await supabase
    .from("receipts")
    .select(
      "id, duplicate_of_receipt_id, retailer_name, purchase_at, total_amount, currency, raw_text",
    )
    .eq("user_id", userId)
    .neq("id", excludeReceiptId)
    .in("status", ["ready", "duplicate"]);

  if (error) {
    throw error;
  }

  return data as ReceiptRow[];
}

function summarizeGroup(group: OcrAssetResult[]): GroupSummary {
  const rawText = group.map((asset) => asset.raw_text).filter(Boolean).join("\n\n");
  const retailerName = getFirstNonNull(group.map((asset) => asset.retailer_name));
  const purchaseAt = getFirstNonNull(group.map((asset) => asset.purchase_at));
  const totalAmount = getFirstNonNull(group.map((asset) => asset.total_amount));
  const currency = getFirstNonNull(group.map((asset) => asset.currency));
  const completion = detectCompletion(rawText);

  return {
    rawText,
    retailerName,
    purchaseAt,
    totalAmount,
    currency,
    completion,
    structuredFieldsUsable: hasUsableStructuredFields({
      retailer_name: retailerName,
      purchase_at: purchaseAt,
      total_amount: totalAmount,
      currency,
    }),
  };
}

function detectDuplicateReceipt(
  extractedFields: {
    retailer_name: string | null;
    purchase_at: string | null;
    total_amount: number | null;
    currency: string | null;
  },
  rawText: string,
  candidates: ReceiptRow[],
) {
  if (extractedFields.total_amount === null) {
    return null;
  }

  const targetRetailer = normalizeRetailer(extractedFields.retailer_name);
  const targetCurrency = normalizeCurrency(extractedFields.currency);

  for (const candidate of candidates) {
    if (candidate.total_amount === null) {
      continue;
    }

    const sameAmount = Number(candidate.total_amount) === Number(extractedFields.total_amount);
    const candidateCurrency = normalizeCurrency(candidate.currency);
    const bothCurrenciesKnown = Boolean(targetCurrency && candidateCurrency);
    const sameCurrency = bothCurrenciesKnown ? candidateCurrency === targetCurrency : null;

    if (!sameAmount || sameCurrency === false) {
      continue;
    }

    const sameRetailer =
      targetRetailer.length > 0 && normalizeRetailer(candidate.retailer_name) === targetRetailer;
    const sameDay = isSamePurchaseDay(candidate.purchase_at, extractedFields.purchase_at);
    const overlappingLines = countOverlappingLines(candidate.raw_text, rawText);
    const hasStrongOverlap = overlappingLines >= 2;
    const supportingSignals = [sameRetailer, sameDay, hasStrongOverlap].filter(Boolean).length;

    if (supportingSignals < (bothCurrenciesKnown ? 2 : 3)) {
      continue;
    }

    return {
      duplicate_of_receipt_id: candidate.duplicate_of_receipt_id ?? candidate.id,
      duplicate_reason:
        bothCurrenciesKnown
          ? "This looks like a duplicate of an earlier receipt based on same total, currency, and matching receipt content."
          : "This looks like a duplicate of an earlier receipt based on same total and matching receipt content.",
    };
  }

  return null;
}

type AdjacencyCandidate = {
  fromId: string;
  toId: string;
  score: number;
};

function scoreAssetAdjacency(leftAsset: OcrAssetResult, rightAsset: OcrAssetResult) {
  const leftCompletion = detectCompletion(leftAsset.raw_text);
  const rightCompletion = detectCompletion(rightAsset.raw_text);
  const leftStructuredFieldsUsable = hasUsableStructuredFields({
    retailer_name: leftAsset.retailer_name,
    purchase_at: leftAsset.purchase_at,
    total_amount: leftAsset.total_amount,
    currency: leftAsset.currency,
  });
  const rightStructuredFieldsUsable = hasUsableStructuredFields({
    retailer_name: rightAsset.retailer_name,
    purchase_at: rightAsset.purchase_at,
    total_amount: rightAsset.total_amount,
    currency: rightAsset.currency,
  });
  const previousIncomplete = leftCompletion.status === "incomplete" || !leftCompletion.hasTotal;
  const sameRetailer =
    normalizeRetailer(leftAsset.retailer_name).length > 0 &&
    normalizeRetailer(leftAsset.retailer_name) === normalizeRetailer(rightAsset.retailer_name);
  const sameDay = isSamePurchaseDay(leftAsset.purchase_at, rightAsset.purchase_at);
  const overlapStrength = countOverlappingLines(leftAsset.raw_text, rightAsset.raw_text);
  const itemOverlapStrength = countOverlappingItems(leftAsset.items, rightAsset.items);
  const continuation =
    (!leftCompletion.hasTotal &&
      (rightAsset.hasTotal || rightAsset.hasFooter || rightAsset.hasPayment)) ||
    (!leftCompletion.hasFooter && rightAsset.hasFooter);
  const sequentialCapture =
    leftAsset.asset.position_hint !== null &&
    rightAsset.asset.position_hint !== null &&
    rightAsset.asset.position_hint === leftAsset.asset.position_hint + 1;
  const bothWeaklyStructured = !leftStructuredFieldsUsable && !rightStructuredFieldsUsable;
  const totalsConflict =
    leftAsset.total_amount !== null &&
    rightAsset.total_amount !== null &&
    Number(leftAsset.total_amount) !== Number(rightAsset.total_amount);
  const bothHaveTotals = leftCompletion.hasTotal && rightCompletion.hasTotal;
  const hasBridgeSignal = overlapStrength >= 1 || itemOverlapStrength >= 1 || continuation;

  if (totalsConflict || !hasBridgeSignal) {
    return null;
  }

  if (
    !previousIncomplete &&
    !(sequentialCapture && !bothHaveTotals && (itemOverlapStrength >= 1 || overlapStrength >= 2))
  ) {
    return null;
  }

  let score = 0;
  if (overlapStrength >= 2) score += 2.5;
  else if (overlapStrength >= 1) score += 1.5;
  if (itemOverlapStrength >= 2) score += 3;
  else if (itemOverlapStrength >= 1) score += 2;
  if (sameRetailer) score += 1.5;
  if (sameDay) score += 1;
  if (continuation) score += 1.25;
  if (sequentialCapture) score += 0.75;
  if (bothWeaklyStructured) score += 0.5;
  if (leftCompletion.status === "incomplete" && rightCompletion.status === "ready") {
    score += 0.5;
  }

  if (bothHaveTotals && overlapStrength < 2 && itemOverlapStrength < 1) {
    return null;
  }

  if (score < 2.5) {
    return null;
  }

  return score;
}

function wouldCreateCycle(
  outgoingById: Map<string, string>,
  fromId: string,
  toId: string,
) {
  let currentId: string | undefined = toId;

  while (currentId) {
    if (currentId === fromId) {
      return true;
    }

    currentId = outgoingById.get(currentId);
  }

  return false;
}

function buildAssetGroups(assets: OcrAssetResult[]) {
  if (assets.length <= 1) {
    return assets.map((asset) => [asset]);
  }

  const adjacencyCandidates: AdjacencyCandidate[] = [];

  for (const leftAsset of assets) {
    for (const rightAsset of assets) {
      if (leftAsset.asset.id === rightAsset.asset.id) {
        continue;
      }

      const score = scoreAssetAdjacency(leftAsset, rightAsset);

      if (score === null) {
        continue;
      }

      adjacencyCandidates.push({
        fromId: leftAsset.asset.id,
        toId: rightAsset.asset.id,
        score,
      });
    }
  }

  adjacencyCandidates.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }

    return left.fromId.localeCompare(right.fromId) || left.toId.localeCompare(right.toId);
  });

  const outgoingById = new Map<string, string>();
  const incomingById = new Map<string, string>();

  for (const candidate of adjacencyCandidates) {
    if (outgoingById.has(candidate.fromId) || incomingById.has(candidate.toId)) {
      continue;
    }

    if (wouldCreateCycle(outgoingById, candidate.fromId, candidate.toId)) {
      continue;
    }

    outgoingById.set(candidate.fromId, candidate.toId);
    incomingById.set(candidate.toId, candidate.fromId);
  }

  const assetById = new Map(assets.map((asset) => [asset.asset.id, asset] as const));
  const visitedIds = new Set<string>();
  const groups: OcrAssetResult[][] = [];

  const roots = assets.filter((asset) => !incomingById.has(asset.asset.id));

  for (const root of roots) {
    if (visitedIds.has(root.asset.id)) {
      continue;
    }

    const group: OcrAssetResult[] = [];
    let currentAsset: OcrAssetResult | undefined = root;

    while (currentAsset && !visitedIds.has(currentAsset.asset.id)) {
      group.push(currentAsset);
      visitedIds.add(currentAsset.asset.id);

      const nextId = outgoingById.get(currentAsset.asset.id);
      currentAsset = nextId ? assetById.get(nextId) : undefined;
    }

    if (group.length > 0) {
      groups.push(group);
    }
  }

  for (const asset of assets) {
    if (!visitedIds.has(asset.asset.id)) {
      groups.push([asset]);
    }
  }

  return groups;
}

async function fetchBatch(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  batchId: string,
) {
  const { data, error } = await supabase
    .from("capture_batches")
    .select("id, user_id, source_type, status, asset_count")
    .eq("id", batchId)
    .single();

  if (error) {
    throw error;
  }

  return data as BatchRow;
}

async function fetchBatchAssets(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  batchId: string,
) {
  const { data, error } = await supabase
    .from("capture_assets")
    .select("id, batch_id, user_id, original_file_path, processing_status, position_hint")
    .eq("batch_id", batchId)
    .order("position_hint", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return data as CaptureAssetRow[];
}

async function requireAuthenticatedUser(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  request: Request,
) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    throw new Error("Missing authorization bearer token.");
  }

  const accessToken = authorization.slice("Bearer ".length).trim();
  const { data, error } = await supabase.auth.getUser(accessToken);

  if (error || !data.user) {
    throw new Error("Unable to verify the signed-in user for batch processing.");
  }

  return data.user;
}

Deno.serve(async (request) => {
  const supabase = getSupabaseAdminClient();
  const { batchId } = await request.json();

  if (!batchId) {
    return jsonResponse(400, { error: "batchId is required." });
  }

  try {
    const user = await requireAuthenticatedUser(supabase, request);
    const batch = await fetchBatch(supabase, batchId);

    if (batch.user_id !== user.id) {
      return jsonResponse(403, { error: "You do not have access to process this batch." });
    }

    await updateBatch(supabase, batchId, { status: "processing", failure_reason: null });

    const assets = await fetchBatchAssets(supabase, batchId);

    if (assets.length === 0) {
      await updateBatch(supabase, batchId, {
        status: "failed",
        failure_reason: "No capture assets were uploaded.",
      });
      return jsonResponse(409, { error: "No capture assets were uploaded." });
    }

    const assetResults = await mapWithConcurrency(assets, ocrConcurrency, async (asset) => {
      try {
        const mimeType = extensionToMimeType(asset.original_file_path);

        if (!supportedImageMimeTypes.has(mimeType) && !supportedPdfMimeTypes.has(mimeType)) {
          throw new Error("Unsupported capture asset type for OCR.");
        }

        const { data: fileData, error: storageError } = await supabase.storage
          .from("receipts")
          .download(asset.original_file_path);

        if (storageError) {
          throw storageError;
        }

        const fileBase64 = arrayBufferToBase64(await fileData.arrayBuffer());
        const parsed = await runOpenAiReceiptOcr(
          fileBase64,
          mimeType,
          getFilenameFromPath(asset.original_file_path),
        );

        await updateCaptureAsset(supabase, asset.id, {
          raw_text: parsed.raw_text,
          ocr_confidence: parsed.ocr_confidence,
          processing_status: "processing",
        });

        return {
          ok: true as const,
          result: {
            asset,
            ...parsed,
          } satisfies OcrAssetResult,
        };
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unexpected asset processing failure.";

        console.error("process-batch asset failed", {
          batchId,
          assetId: asset.id,
          originalFilePath: asset.original_file_path,
          message,
        });

        await updateCaptureAsset(supabase, asset.id, {
          processing_status: "failed",
        });

        return {
          ok: false as const,
          error: message,
        };
      }
    });

    const successfulAssets = assetResults
      .filter((assetResult): assetResult is { ok: true; result: OcrAssetResult } => assetResult.ok)
      .map((assetResult) => assetResult.result);
    const failedAssetCount = assetResults.length - successfulAssets.length;
    const firstFailedAssetReason =
      assetResults.find(
        (assetResult): assetResult is { ok: false; error: string } =>
          !assetResult.ok && typeof assetResult.error === "string" && assetResult.error.trim().length > 0,
      )?.error ?? null;

    if (successfulAssets.length === 0) {
      await updateBatch(supabase, batchId, {
        status: "failed",
        failure_reason:
          failedAssetCount > 0
            ? `All captures in this batch failed during OCR or file handling. ${firstFailedAssetReason ?? ""}`.trim()
            : "No captures could be processed from this batch.",
      });
      return jsonResponse(200, {
        batchId,
        status: "failed",
        receiptsCreated: 0,
      });
    }

    const groups = buildAssetGroups(successfulAssets);

    const createdReceiptIds: string[] = [];

    for (const group of groups) {
      const receiptId = await insertReceipt(
        supabase,
        batch.user_id,
        batch.source_type,
        group[0].asset.original_file_path,
      );

      createdReceiptIds.push(receiptId);
      await insertReceiptPages(supabase, batch.user_id, receiptId, batch.source_type, group);

      const groupSummary = summarizeGroup(group);
      const mergedRawText = groupSummary.rawText;
      const firstResultWithValue = <T,>(selector: (result: OcrAssetResult) => T | null) =>
        getFirstNonNull(group.map(selector));

      const extractedFields = {
        retailer_name: firstResultWithValue((result) => result.retailer_name),
        purchase_at: firstResultWithValue((result) => result.purchase_at),
        total_amount:
          firstResultWithValue((result) => result.total_amount) ??
          extractTotalFromRawText(mergedRawText),
        currency: firstResultWithValue((result) => result.currency),
        vat_amount: firstResultWithValue((result) => result.vat_amount),
        payment_method: firstResultWithValue((result) => result.payment_method),
      };

      const completion = groupSummary.completion;
      const structuredFieldsUsable = hasUsableStructuredFields(extractedFields);
      const duplicate =
        completion.status === "ready" && structuredFieldsUsable
          ? detectDuplicateReceipt(
              extractedFields,
              mergedRawText,
              await fetchDuplicateCandidates(supabase, batch.user_id, receiptId),
            )
          : null;

      const finalStatus = duplicate
        ? "duplicate"
        : completion.status === "ready" && !structuredFieldsUsable
          ? "incomplete"
          : completion.status;

      const completionReason =
        finalStatus === "incomplete" && !structuredFieldsUsable
          ? "OCR text was captured, but the key receipt fields could not be confidently extracted yet."
          : completion.completion_reason;

      const confidences = group
        .map((asset) => asset.ocr_confidence)
        .filter((value): value is number => value !== null);

      const mergedItems = mergeGroupItems(group, extractedFields.currency);
      await replaceReceiptItems(
        supabase,
        receiptId,
        batch.user_id,
        mergedItems,
      );

      const { error: updateReceiptError } = await supabase
        .from("receipts")
        .update({
          status: finalStatus,
          retailer_name: extractedFields.retailer_name,
          purchase_at: extractedFields.purchase_at,
          total_amount: extractedFields.total_amount,
          currency: extractedFields.currency,
          vat_amount: extractedFields.vat_amount,
          payment_method: extractedFields.payment_method,
          raw_text: mergedRawText,
          ocr_provider: "openai",
          ocr_confidence: averageConfidence(confidences),
          completion_confidence: completion.completion_confidence,
          completion_reason: completionReason,
          duplicate_of_receipt_id: duplicate?.duplicate_of_receipt_id ?? null,
          duplicate_reason: duplicate?.duplicate_reason ?? null,
          failure_reason: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", receiptId);

      if (updateReceiptError) {
        throw updateReceiptError;
      }

      for (const asset of group) {
        await updateCaptureAsset(supabase, asset.asset.id, {
          receipt_id: receiptId,
          processing_status: "grouped",
          raw_text: asset.raw_text,
          ocr_confidence: asset.ocr_confidence,
        });
      }
    }

    await updateBatch(supabase, batchId, {
      status: failedAssetCount > 0 ? "needs_review" : "completed",
      failure_reason:
        failedAssetCount > 0
          ? `${failedAssetCount} capture${failedAssetCount === 1 ? "" : "s"} failed during processing.`
          : null,
    });

    return jsonResponse(200, {
      batchId,
      status: failedAssetCount > 0 ? "needs_review" : "completed",
      receiptsCreated: createdReceiptIds.length,
      failedAssetCount,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected batch processing failure.";

    try {
      await updateBatch(supabase, batchId, { status: "failed", failure_reason: message });
    } catch {
      return jsonResponse(500, { error: message });
    }

    return jsonResponse(500, {
      batchId,
      status: "failed",
      error: message,
    });
  }
});
