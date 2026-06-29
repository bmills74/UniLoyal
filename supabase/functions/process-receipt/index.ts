import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const openAiApiKey = Deno.env.get("OPENAI_API_KEY");
const openAiModel = Deno.env.get("OPENAI_OCR_MODEL") ?? "gpt-4.1-mini";

const supportedImageMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const supportedPdfMimeTypes = new Set(["application/pdf"]);

type ReceiptRow = {
  id: string;
  user_id: string;
  status: "uploaded" | "processing" | "ready" | "incomplete" | "duplicate" | "failed";
  original_file_path: string;
};

type DuplicateCandidateRow = {
  id: string;
  status: "ready" | "duplicate";
  retailer_name: string | null;
  purchase_at: string | null;
  total_amount: number | null;
  currency: string | null;
  raw_text: string | null;
  duplicate_of_receipt_id: string | null;
};

type ReceiptPageRow = {
  id: string;
  receipt_id: string;
  user_id: string;
  page_number: number | null;
  original_file_path: string;
};

type OcrResult = {
  raw_text: string;
  retailer_name: string | null;
  purchase_at: string | null;
  total_amount: number | null;
  currency: string | null;
  vat_amount: number | null;
  payment_method: string | null;
  ocr_confidence: number | null;
  items: OcrItemResult[];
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

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getSupabaseAdminClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing Supabase service configuration for process-receipt.");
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
      return {
        price_per_unit: basePrice / (totalSize / 1000),
        price_unit: "kg",
      };
    case "kg":
      return {
        price_per_unit: basePrice / totalSize,
        price_unit: "kg",
      };
    case "ml":
      return {
        price_per_unit: basePrice / (totalSize / 1000),
        price_unit: "l",
      };
    case "cl":
      return {
        price_per_unit: basePrice / (totalSize / 100),
        price_unit: "l",
      };
    case "l":
      return {
        price_per_unit: basePrice / totalSize,
        price_unit: "l",
      };
    case "ct":
    case "pk":
    case "bt":
      return {
        price_per_unit: basePrice / totalSize,
        price_unit: input.size_unit,
      };
    default:
      return {
        price_per_unit: null,
        price_unit: null,
      };
  }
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
    /\b(thank you|thanks for shopping|vat reg|returns|visit again|receipt)\b/.test(
      normalized,
    );

  let score = 0;

  if (hasTotal) {
    score += 0.5;
  }

  if (hasPayment) {
    score += 0.3;
  }

  if (hasFooter) {
    score += 0.2;
  }

  if (score >= 0.5) {
    return {
      status: "ready" as const,
      completion_confidence: Math.min(score, 1),
      completion_reason: null,
    };
  }

  return {
    status: "incomplete" as const,
    completion_confidence: score,
    completion_reason:
      "This receipt may continue on another page. Add more pages if the total or closing section is missing.",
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

async function updateReceipt(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receiptId: string,
  fields: Record<string, unknown>,
) {
  const { error } = await supabase
    .from("receipts")
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq("id", receiptId);

  if (error) {
    throw error;
  }
}

async function updateReceiptPage(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  pageId: string,
  fields: Record<string, unknown>,
) {
  const { error } = await supabase
    .from("receipt_pages")
    .update({
      ...fields,
      updated_at: new Date().toISOString(),
    })
    .eq("id", pageId);

  if (error) {
    throw error;
  }
}

async function replaceReceiptItems(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receiptId: string,
  userId: string | null,
  items: Array<{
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
    currency: string | null;
    position: number | null;
    confidence: number | null;
  }>,
) {
  const { error: deleteError } = await supabase.from("receipt_items").delete().eq("receipt_id", receiptId);

  if (deleteError) {
    throw deleteError;
  }

  if (items.length === 0 || !userId) {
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

async function failReceipt(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receiptId: string,
  reason: string,
) {
  await replaceReceiptItems(supabase, receiptId, null, []);
  await updateReceipt(supabase, receiptId, {
    status: "failed",
    duplicate_of_receipt_id: null,
    duplicate_reason: null,
    failure_reason: reason,
  });
}

async function fetchReceipt(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receiptId: string,
) {
  const { data, error } = await supabase
    .from("receipts")
    .select("id, user_id, status, original_file_path")
    .eq("id", receiptId)
    .single();

  if (error) {
    throw error;
  }

  return data as ReceiptRow;
}

async function fetchReceiptPages(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receiptId: string,
) {
  const { data, error } = await supabase
    .from("receipt_pages")
    .select("id, receipt_id, user_id, page_number, original_file_path")
    .eq("receipt_id", receiptId)
    .order("page_number", { ascending: true })
    .order("created_at", { ascending: true });

  if (error) {
    throw error;
  }

  return data as ReceiptPageRow[];
}

async function fetchDuplicateCandidates(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receipt: ReceiptRow,
) {
  const { data, error } = await supabase
    .from("receipts")
    .select(
      "id, status, retailer_name, purchase_at, total_amount, currency, raw_text, duplicate_of_receipt_id",
    )
    .eq("user_id", receipt.user_id)
    .neq("id", receipt.id)
    .in("status", ["ready", "duplicate"]);

  if (error) {
    throw error;
  }

  return data as DuplicateCandidateRow[];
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

  if (!accessToken) {
    throw new Error("Missing authorization bearer token.");
  }

  const { data, error } = await supabase.auth.getUser(accessToken);

  if (error || !data.user) {
    throw new Error("Unable to verify the signed-in user for receipt processing.");
  }

  return data.user;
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
    throw new Error("OPENAI_API_KEY is not configured for the process-receipt function.");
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

  return {
    raw_text: normalizeText(parsed.raw_text) ?? "",
    retailer_name: normalizeText(parsed.retailer_name),
    purchase_at: normalizeDate(parsed.purchase_at),
    total_amount: normalizeNumber(parsed.total_amount),
    currency: normalizeCurrency(normalizeText(parsed.currency)),
    vat_amount: normalizeNumber(parsed.vat_amount),
    payment_method: normalizeText(parsed.payment_method),
    ocr_confidence: normalizeNumber(parsed.ocr_confidence),
    items: normalizeItems(parsed.items),
  } satisfies OcrResult;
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
        price_unit:
          normalizeText(typedItem.price_unit) ?? derivedPricePerUnit.price_unit,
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

      const typedContentItem = contentItem as {
        type?: unknown;
        text?: unknown;
      };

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

function averageConfidence(values: number[]) {
  if (values.length === 0) {
    return null;
  }

  const total = values.reduce((sum, value) => sum + value, 0);
  return total / values.length;
}

function detectDuplicateReceipt(
  extractedFields: {
    retailer_name: string | null;
    purchase_at: string | null;
    total_amount: number | null;
    currency: string | null;
  },
  rawText: string,
  candidates: DuplicateCandidateRow[],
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

    const canonicalReceiptId = candidate.duplicate_of_receipt_id ?? candidate.id;
    const evidence = [
      "same total",
      bothCurrenciesKnown ? "same currency" : null,
      sameRetailer ? "same retailer" : null,
      sameDay ? "same purchase date" : null,
      hasStrongOverlap ? `${overlappingLines} overlapping OCR lines` : null,
    ]
      .filter(Boolean)
      .join(", ");

    return {
      duplicate_of_receipt_id: canonicalReceiptId,
      duplicate_reason: `This looks like a duplicate of an earlier receipt based on ${evidence}.`,
    };
  }

  return null;
}

Deno.serve(async (request) => {
  const supabase = getSupabaseAdminClient();
  const { receiptId } = await request.json();

  if (!receiptId) {
    return jsonResponse(400, { error: "receiptId is required." });
  }

  try {
    const user = await requireAuthenticatedUser(supabase, request);
    const receipt = await fetchReceipt(supabase, receiptId);

    if (receipt.user_id !== user.id) {
      return jsonResponse(403, {
        error: "You do not have access to process this receipt.",
      });
    }

    await updateReceipt(supabase, receiptId, {
      status: "processing",
      duplicate_of_receipt_id: null,
      duplicate_reason: null,
      completion_reason: null,
      failure_reason: null,
    });
    await replaceReceiptItems(supabase, receiptId, null, []);

    const pages = await fetchReceiptPages(supabase, receiptId);

    if (pages.length === 0) {
      await failReceipt(supabase, receiptId, "No receipt pages were uploaded.");
      return jsonResponse(409, { error: "No receipt pages were uploaded." });
    }

    const pageResults: OcrResult[] = [];
    const extractedItems: Array<{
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
      currency: string | null;
      position: number | null;
      confidence: number | null;
    }> = [];
    let nextItemPosition = 1;

    for (const page of pages) {
      if (page.original_file_path === "pending") {
        await failReceipt(
          supabase,
          receiptId,
          "One or more receipt pages were not fully uploaded. Re-upload and try again.",
        );
        return jsonResponse(409, { error: "A receipt page is still pending." });
      }

      const mimeType = extensionToMimeType(page.original_file_path);

      if (!supportedImageMimeTypes.has(mimeType) && !supportedPdfMimeTypes.has(mimeType)) {
        await failReceipt(
          supabase,
          receiptId,
          "Unsupported receipt file type for OCR.",
        );
        return jsonResponse(200, {
          receiptId,
          status: "failed",
          message: "Unsupported file type for current OCR worker.",
        });
      }

      const { data: fileData, error: storageError } = await supabase.storage
        .from("receipts")
        .download(page.original_file_path);

      if (storageError) {
        throw storageError;
      }

      const fileBase64 = arrayBufferToBase64(await fileData.arrayBuffer());
      const parsed = await runOpenAiReceiptOcr(
        fileBase64,
        mimeType,
        getFilenameFromPath(page.original_file_path),
      );

      await updateReceiptPage(supabase, page.id, {
        raw_text: parsed.raw_text,
        ocr_confidence: parsed.ocr_confidence,
      });

      for (const item of parsed.items) {
        extractedItems.push({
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
          currency: parsed.currency,
          position: nextItemPosition,
          confidence: item.confidence,
        });
        nextItemPosition += 1;
      }

      pageResults.push(parsed);
    }

    const mergedRawText = pageResults.map((result) => result.raw_text).filter(Boolean).join("\n\n");

    if (!mergedRawText.trim()) {
      await failReceipt(
        supabase,
        receiptId,
        "OCR completed but no readable text was extracted from the uploaded pages.",
      );
      return jsonResponse(200, {
        receiptId,
        status: "failed",
        message: "No OCR text was extracted.",
      });
    }

    const firstResultWithValue = <T,>(selector: (result: OcrResult) => T | null) =>
      pageResults.map(selector).find((value) => value !== null) ?? null;

    const completion = detectCompletion(mergedRawText);
    const confidences = pageResults
      .map((result) => result.ocr_confidence)
      .filter((value): value is number => value !== null);

    const extractedFields = {
      retailer_name: firstResultWithValue((result) => result.retailer_name),
      purchase_at: firstResultWithValue((result) => result.purchase_at),
      total_amount:
        firstResultWithValue((result) => result.total_amount) ?? extractTotalFromRawText(mergedRawText),
      currency: firstResultWithValue((result) => result.currency),
      vat_amount: firstResultWithValue((result) => result.vat_amount),
      payment_method: firstResultWithValue((result) => result.payment_method),
    };
    const itemCurrency = extractedFields.currency;

    await replaceReceiptItems(
      supabase,
      receiptId,
      receipt.user_id,
      extractedItems.map((item) => ({
        ...item,
        currency: item.currency ?? itemCurrency,
      })),
    );

    const structuredFieldsUsable = hasUsableStructuredFields(extractedFields);
    const duplicate =
      completion.status === "ready" && structuredFieldsUsable
        ? detectDuplicateReceipt(
            extractedFields,
            mergedRawText,
            await fetchDuplicateCandidates(supabase, receipt),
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

    await updateReceipt(supabase, receiptId, {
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
    });

    return jsonResponse(200, {
      receiptId,
      status: finalStatus,
      provider: "openai",
      pagesProcessed: pages.length,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected OCR processing failure.";

    try {
      await failReceipt(supabase, receiptId, message);
    } catch {
      return jsonResponse(500, { error: message });
    }

    return jsonResponse(500, {
      receiptId,
      status: "failed",
      error: message,
    });
  }
});
