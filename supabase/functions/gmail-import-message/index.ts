import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "jsr:@supabase/supabase-js@2";
import { parseAmazonOrderEmail } from "../_shared/provider-parsers.mjs";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const googleClientId = Deno.env.get("GOOGLE_CLIENT_ID");
const googleClientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");

type GmailMessagePart = {
  filename?: string;
  mimeType?: string;
  body?: { attachmentId?: string; size?: number; data?: string };
  parts?: GmailMessagePart[];
};

type GmailMessageResponse = {
  id: string;
  snippet?: string;
  payload?: GmailMessagePart & {
    headers?: Array<{ name?: string; value?: string }>;
  };
};

type ParsedEmailItem = {
  description: string;
  normalizedName: string;
  quantity: number | null;
  unitPrice: number | null;
  lineTotal: number | null;
  currency: string | null;
  position: number;
};

type ParsedEmailReceipt = {
  retailerName: string;
  purchaseAt: string | null;
  totalAmount: number | null;
  currency: string | null;
  rawText: string;
  paymentMethod: string | null;
  items: ParsedEmailItem[];
  duplicateKey: string | null;
};

type ProviderParserInput = {
  htmlBody: string | null;
  textBody: string | null;
  snippet: string | null;
  receivedAt: string | null;
  subject: string | null;
};

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getSupabaseAdminClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing Supabase service configuration for gmail-import-message.");
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey);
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
    throw new Error("Unable to verify the signed-in user for Gmail import.");
  }

  return data.user;
}

function decodeBase64Url(value: string | null | undefined) {
  if (!value) {
    return null;
  }

  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (normalized.length % 4)) % 4);

  try {
    const bytes = Uint8Array.from(atob(`${normalized}${padding}`), (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

async function getGmailAccessToken(refreshToken: string) {
  if (!googleClientId || !googleClientSecret) {
    throw new Error("Google OAuth credentials are not configured.");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: googleClientId,
      client_secret: googleClientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const payload = await response.json();

  if (!response.ok || typeof payload?.access_token !== "string") {
    throw new Error(
      typeof payload?.error_description === "string"
        ? payload.error_description
        : "Unable to refresh Gmail access token.",
    );
  }

  return payload.access_token as string;
}

async function gmailFetch<T>(accessToken: string, path: string) {
  const response = await fetch(`https://gmail.googleapis.com/gmail/v1/${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof payload?.error?.message === "string"
        ? payload.error.message
        : "Gmail API request failed.",
    );
  }

  return payload as T;
}

function collectBodyParts(part: GmailMessagePart | undefined, mimeType: string): GmailMessagePart[] {
  if (!part) {
    return [];
  }

  const directPart = part.mimeType === mimeType ? [part] : [];
  const childParts = (part.parts ?? []).flatMap((childPart) => collectBodyParts(childPart, mimeType));

  return [...directPart, ...childParts];
}

async function fetchBodyPartData(accessToken: string, messageId: string, part: GmailMessagePart) {
  if (part.body?.data) {
    return decodeBase64Url(part.body.data);
  }

  if (!part.body?.attachmentId) {
    return null;
  }

  const payload = await gmailFetch<{ data?: string }>(
    accessToken,
    `users/me/messages/${messageId}/attachments/${part.body.attachmentId}`,
  );

  return decodeBase64Url(payload.data);
}

async function fetchMessageBodies(accessToken: string, messageId: string) {
  const message = await gmailFetch<GmailMessageResponse>(
    accessToken,
    `users/me/messages/${messageId}?format=full`,
  );
  const htmlParts = collectBodyParts(message.payload, "text/html");
  const textParts = collectBodyParts(message.payload, "text/plain");

  const htmlChunks = (
    await Promise.all(htmlParts.map((part) => fetchBodyPartData(accessToken, message.id, part)))
  ).filter((value): value is string => Boolean(value?.trim()));

  const textChunks = (
    await Promise.all(textParts.map((part) => fetchBodyPartData(accessToken, message.id, part)))
  ).filter((value): value is string => Boolean(value?.trim()));

  return {
    htmlBody: htmlChunks.join("\n\n") || null,
    textBody: textChunks.join("\n\n") || null,
    snippet: message.snippet ?? null,
  };
}

const providerParsers: Record<string, (input: ProviderParserInput) => ParsedEmailReceipt> = {
  amazon: parseAmazonOrderEmail,
};

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  const supabase = getSupabaseAdminClient();
  const requestBody = await request.clone().json().catch(() => ({}));

  try {
    const user = await requireAuthenticatedUser(supabase, request);
    const emailMessageId =
      typeof requestBody?.emailMessageId === "string" && requestBody.emailMessageId.trim()
        ? requestBody.emailMessageId.trim()
        : null;

    if (!emailMessageId) {
      throw new Error("emailMessageId is required.");
    }

    const { data: message, error: messageError } = await supabase
      .from("email_messages")
      .select(
        "id, user_id, provider_message_id, subject, snippet, received_at, source_hint, html_body, text_body, imported_receipt_id, import_run_id",
      )
      .eq("id", emailMessageId)
      .eq("user_id", user.id)
      .single();

    if (messageError || !message) {
      throw new Error("Email candidate not found.");
    }

    if (message.imported_receipt_id) {
      return jsonResponse(200, {
        receiptId: message.imported_receipt_id,
        alreadyImported: true,
      });
    }

    const sourceHint = message.source_hint as string | null;
    const providerParser = sourceHint ? providerParsers[sourceHint] : null;

    console.log("gmail-import-message candidate", {
      emailMessageId,
      sourceHint,
      subject: message.subject,
      importRunId: message.import_run_id,
      hasStoredHtmlBody: Boolean(message.html_body),
      hasStoredTextBody: Boolean(message.text_body),
    });

    if (!providerParser) {
      throw new Error("This email provider is not supported for import yet.");
    }

    let htmlBody = message.html_body as string | null;
    let textBody = message.text_body as string | null;
    let snippet = message.snippet as string | null;

    if (!htmlBody && !textBody) {
      const { data: connection, error: connectionError } = await supabase
        .from("email_connections")
        .select("refresh_token")
        .eq("user_id", user.id)
        .eq("provider", "gmail")
        .single();

      if (connectionError || !connection) {
        throw new Error("Reconnect Gmail before importing this email.");
      }

      const accessToken = await getGmailAccessToken(connection.refresh_token as string);
      const fetchedBodies = await fetchMessageBodies(accessToken, message.provider_message_id as string);
      htmlBody = fetchedBodies.htmlBody;
      textBody = fetchedBodies.textBody;
      snippet = snippet ?? fetchedBodies.snippet;

      await supabase
        .from("email_messages")
        .update({
          html_body: htmlBody,
          text_body: textBody,
          updated_at: new Date().toISOString(),
        })
        .eq("id", message.id);
    }

    console.log("gmail-import-message body preview", {
      emailMessageId,
      sourceHint,
      hasHtmlBody: Boolean(htmlBody),
      hasTextBody: Boolean(textBody),
      snippet,
      htmlPreview: htmlBody?.slice(0, 1500) ?? null,
      textPreview: textBody?.slice(0, 1500) ?? null,
    });

    const parsed = providerParser({
      htmlBody,
      textBody,
      snippet,
      receivedAt: (message.received_at as string | null) ?? null,
      subject: (message.subject as string | null) ?? null,
    });

    const { data: duplicateReceipt } = await supabase
      .from("receipts")
      .select("id")
      .eq("user_id", user.id)
      .eq("retailer_name", parsed.retailerName)
      .eq("purchase_at", parsed.purchaseAt)
      .eq("total_amount", parsed.totalAmount)
      .maybeSingle();

    if (duplicateReceipt?.id) {
      await supabase
        .from("email_messages")
        .update({
          import_status: "imported",
          imported_receipt_id: duplicateReceipt.id,
          import_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", message.id);

      return jsonResponse(200, {
        receiptId: duplicateReceipt.id,
        alreadyImported: true,
      });
    }

    const { data: receipt, error: receiptError } = await supabase
      .from("receipts")
      .insert({
        user_id: user.id,
        source_type: "upload",
        status: "ready",
        retailer_name: parsed.retailerName,
        purchase_at: parsed.purchaseAt,
        total_amount: parsed.totalAmount,
        currency: parsed.currency,
        payment_method: parsed.paymentMethod,
        raw_text: parsed.rawText,
        original_file_path: "pending",
        ocr_provider: `gmail_${sourceHint}_parser`,
        ocr_confidence: 1,
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (receiptError || !receipt) {
      throw receiptError ?? new Error("Unable to create imported receipt.");
    }

    const itemRows = parsed.items.map((item) => ({
      receipt_id: receipt.id,
      user_id: user.id,
      description: item.description,
      normalized_name: item.normalizedName,
      quantity: item.quantity,
      unit_price: item.unitPrice,
      line_total: item.lineTotal,
      currency: item.currency,
      position: item.position,
      confidence: 1,
    }));

    const { error: itemsError } = await supabase.from("receipt_items").insert(itemRows);

    if (itemsError) {
      throw itemsError;
    }

    await supabase
      .from("email_messages")
      .update({
        import_status: "imported",
        ignored: false,
        imported_receipt_id: receipt.id,
        import_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", message.id);

    if (message.import_run_id) {
      const { data: run } = await supabase
        .from("email_import_runs")
        .select("emails_imported")
        .eq("id", message.import_run_id)
        .maybeSingle();

      await supabase
        .from("email_import_runs")
        .update({
          emails_imported: ((run?.emails_imported as number | null) ?? 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", message.import_run_id);
    }

    return jsonResponse(200, {
      receiptId: receipt.id,
      imported: true,
      itemsImported: itemRows.length,
    });
  } catch (error) {
    const emailMessageId =
      typeof requestBody?.emailMessageId === "string" && requestBody.emailMessageId.trim()
        ? requestBody.emailMessageId.trim()
        : null;

    if (emailMessageId) {
      await supabase
        .from("email_messages")
        .update({
          import_status: "failed",
          import_error: error instanceof Error ? error.message : "Unexpected import failure.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", emailMessageId);
    }

    return jsonResponse(500, {
      error: error instanceof Error ? error.message : "Unable to import email message.",
    });
  }
});
