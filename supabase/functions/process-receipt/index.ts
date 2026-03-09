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

type ReceiptRow = {
  id: string;
  user_id: string;
  status: "uploaded" | "processing" | "ready" | "failed";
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

async function failReceipt(
  supabase: ReturnType<typeof getSupabaseAdminClient>,
  receiptId: string,
  reason: string,
) {
  await updateReceipt(supabase, receiptId, {
    status: "failed",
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

async function runOpenAiReceiptOcr(imageBase64: string, mimeType: string) {
  if (!openAiApiKey) {
    throw new Error(
      "OPENAI_API_KEY is not configured for the process-receipt function.",
    );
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
                'Read this receipt image and return a JSON object with these exact keys: raw_text, retailer_name, purchase_at, total_amount, currency, vat_amount, payment_method, ocr_confidence. purchase_at should be an ISO 8601 string or null. total_amount and vat_amount should be numbers or null. ocr_confidence should be a number between 0 and 1 or null.',
            },
            {
              type: "input_image",
              image_url: `data:${mimeType};base64,${imageBase64}`,
            },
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
    currency: normalizeText(parsed.currency)?.toUpperCase() ?? null,
    vat_amount: normalizeNumber(parsed.vat_amount),
    payment_method: normalizeText(parsed.payment_method),
    ocr_confidence: normalizeNumber(parsed.ocr_confidence),
  } satisfies OcrResult;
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
        (typedContentItem.type === "output_text" ||
          typedContentItem.type === "text") &&
        typeof typedContentItem.text === "string" &&
        typedContentItem.text.trim()
      ) {
        return typedContentItem.text;
      }
    }
  }

  return "";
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
      failure_reason: null,
    });

    if (receipt.original_file_path === "pending") {
      await failReceipt(
        supabase,
        receiptId,
        "Receipt file upload was incomplete. Re-upload the receipt and try again.",
      );
      return jsonResponse(409, { error: "Receipt file path is still pending." });
    }

    const mimeType = extensionToMimeType(receipt.original_file_path);

    if (!supportedImageMimeTypes.has(mimeType)) {
      await failReceipt(
        supabase,
        receiptId,
        mimeType === "application/pdf"
          ? "PDF OCR is not implemented yet for this provider path."
          : "Unsupported receipt file type for OCR.",
      );
      return jsonResponse(200, {
        receiptId,
        status: "failed",
        message: "Unsupported file type for current OCR worker.",
      });
    }

    const { data: fileData, error: storageError } = await supabase.storage
      .from("receipts")
      .download(receipt.original_file_path);

    if (storageError) {
      throw storageError;
    }

    const imageBase64 = arrayBufferToBase64(await fileData.arrayBuffer());
    const parsed = await runOpenAiReceiptOcr(imageBase64, mimeType);

    if (!parsed.raw_text) {
      await failReceipt(
        supabase,
        receiptId,
        "OCR completed but no readable text was extracted from the receipt image.",
      );
      return jsonResponse(200, {
        receiptId,
        status: "failed",
        message: "No OCR text was extracted.",
      });
    }

    await updateReceipt(supabase, receiptId, {
      status: "ready",
      retailer_name: parsed.retailer_name,
      purchase_at: parsed.purchase_at,
      total_amount: parsed.total_amount,
      currency: parsed.currency,
      vat_amount: parsed.vat_amount,
      payment_method: parsed.payment_method,
      raw_text: parsed.raw_text,
      ocr_provider: "openai",
      ocr_confidence: parsed.ocr_confidence,
      failure_reason: null,
    });

    return jsonResponse(200, {
      receiptId,
      status: "ready",
      provider: "openai",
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
