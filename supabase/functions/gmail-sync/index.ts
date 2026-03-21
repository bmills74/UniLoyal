import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const googleClientId = Deno.env.get("GOOGLE_CLIENT_ID");
const googleClientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");

type GmailListResponse = {
  messages?: Array<{ id: string; threadId?: string }>;
};

type GmailMessageHeader = {
  name?: string;
  value?: string;
};

type GmailMessagePart = {
  filename?: string;
  mimeType?: string;
  body?: { attachmentId?: string; size?: number; data?: string };
  parts?: GmailMessagePart[];
};

type GmailMessageResponse = {
  id: string;
  threadId?: string;
  snippet?: string;
  internalDate?: string;
  payload?: {
    headers?: GmailMessageHeader[];
    parts?: GmailMessagePart[];
    filename?: string;
    mimeType?: string;
    body?: { attachmentId?: string; size?: number; data?: string };
  };
};

type EmailProviderRule = {
  id: string;
  senderPatterns: RegExp[];
  subjectPatterns: RegExp[];
};

const supportedEmailProviders: EmailProviderRule[] = [
  {
    id: "amazon",
    senderPatterns: [
      /amazon\.(co\.uk|com|de|fr|it|es|nl|se|pl|com\.mx|com\.au)/i,
      /@amazon\./i,
      /<auto-confirm@amazon\./i,
      /<shipment-tracking@amazon\./i,
      /<store-news@amazon\./i,
    ],
    subjectPatterns: [/\bordered\b/i],
  },
];

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getSupabaseAdminClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing Supabase service configuration for gmail-sync.");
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
    throw new Error("Unable to verify the signed-in user for Gmail sync.");
  }

  return data.user;
}

function getHeader(headers: GmailMessageHeader[] | undefined, name: string) {
  return headers?.find((header) => header.name?.toLowerCase() === name.toLowerCase())?.value ?? null;
}

function collectAttachmentParts(part: GmailMessagePart | undefined): GmailMessagePart[] {
  if (!part) {
    return [];
  }

  const directAttachment =
    part.body?.attachmentId && part.filename
      ? [part]
      : [];

  const childAttachments = (part.parts ?? []).flatMap((childPart) => collectAttachmentParts(childPart));
  return [...directAttachment, ...childAttachments];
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

async function fetchBodyPartData(
  accessToken: string,
  messageId: string,
  part: GmailMessagePart,
) {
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

function collectBodyParts(part: GmailMessagePart | undefined, mimeType: string): GmailMessagePart[] {
  if (!part) {
    return [];
  }

  const directPart = part.mimeType === mimeType ? [part] : [];
  const childParts = (part.parts ?? []).flatMap((childPart) => collectBodyParts(childPart, mimeType));

  return [...directPart, ...childParts];
}

async function extractMessageBodies(accessToken: string, message: GmailMessageResponse) {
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
  };
}

function detectEmailProvider(input: {
  fromAddress: string | null;
  subject: string | null;
  snippet: string | null;
  htmlBody: string | null;
  textBody: string | null;
}) {
  const fromAddress = input.fromAddress ?? "";
  const subject = input.subject ?? "";

  for (const provider of supportedEmailProviders) {
    const senderMatched = provider.senderPatterns.some((pattern) => pattern.test(fromAddress));
    const subjectMatched = provider.subjectPatterns.some((pattern) => pattern.test(subject));

    if (senderMatched && subjectMatched) {
      return provider.id;
    }
  }

  return null;
}

function shouldQueueForReview(providerId: string | null) {
  return Boolean(providerId);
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

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  const supabase = getSupabaseAdminClient();
  let runId: string | null = null;

  try {
    const user = await requireAuthenticatedUser(supabase, request);
    const body = await request.json().catch(() => ({}));
    const lookbackDays =
      typeof body?.lookbackDays === "number" && body.lookbackDays > 0
        ? Math.min(body.lookbackDays, 90)
        : 30;

    const { data: connection, error: connectionError } = await supabase
      .from("email_connections")
      .select("id, refresh_token, email_address")
      .eq("user_id", user.id)
      .eq("provider", "gmail")
      .single();

    if (connectionError || !connection) {
      throw new Error("Connect Gmail before running sync.");
    }

    const { data: run, error: runError } = await supabase
      .from("email_import_runs")
      .insert({
        user_id: user.id,
        provider: "gmail",
        status: "running",
      })
      .select("id")
      .single();

    if (runError) {
      throw runError;
    }

    runId = run.id as string;

    await supabase
      .from("email_messages")
      .update({
        import_status: "ignored",
        ignored: true,
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", user.id)
      .eq("import_status", "pending_review")
      .is("imported_receipt_id", null);

    const accessToken = await getGmailAccessToken(connection.refresh_token as string);
    const query = `newer_than:${lookbackDays}d (amazon AND ordered)`;
    const listResponse = await gmailFetch<GmailListResponse>(
      accessToken,
      `users/me/messages?q=${encodeURIComponent(query)}&maxResults=50`,
    );
    const messages = listResponse.messages ?? [];
    let matchedCount = 0;

    for (const messageRef of messages) {
      const message = await gmailFetch<GmailMessageResponse>(
        accessToken,
        `users/me/messages/${messageRef.id}?format=full`,
      );
      const headers = message.payload?.headers ?? [];
      const fromAddress = getHeader(headers, "From");
      const subject = getHeader(headers, "Subject");
      const receivedAt = message.internalDate
        ? new Date(Number(message.internalDate)).toISOString()
        : null;
      const { htmlBody, textBody } = await extractMessageBodies(accessToken, message);
      const sourceHint = detectEmailProvider({
        fromAddress,
        subject,
        snippet: message.snippet ?? null,
        htmlBody,
        textBody,
      });
      const attachments = collectAttachmentParts(message.payload);
      const matchedAsReceipt = shouldQueueForReview(sourceHint);

      if (matchedAsReceipt) {
        matchedCount += 1;
      }

      const { data: upsertedMessage, error: messageError } = await supabase
        .from("email_messages")
        .upsert(
          {
            user_id: user.id,
            import_run_id: runId,
            provider: "gmail",
            provider_message_id: message.id,
            provider_thread_id: message.threadId ?? messageRef.threadId ?? null,
            from_address: fromAddress,
            subject,
            snippet: message.snippet ?? null,
            html_body: htmlBody,
            text_body: textBody,
            received_at: receivedAt,
            matched_as_receipt: matchedAsReceipt,
            source_hint: sourceHint,
            import_status: matchedAsReceipt ? "pending_review" : "ignored",
            ignored: !matchedAsReceipt,
            import_error: null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,provider,provider_message_id" },
        )
        .select("id")
        .single();

      if (messageError) {
        throw messageError;
      }

      const messageId = upsertedMessage.id as string;

      for (const attachment of attachments) {
        const { error: attachmentError } = await supabase
          .from("email_attachments")
          .upsert(
            {
              message_id: messageId,
              filename: attachment.filename ?? null,
              mime_type: attachment.mimeType ?? null,
              size_bytes: attachment.body?.size ?? null,
              provider_attachment_id: attachment.body?.attachmentId,
              download_status: "pending",
              updated_at: new Date().toISOString(),
            },
            { onConflict: "message_id,provider_attachment_id" },
          );

        if (attachmentError) {
          throw attachmentError;
        }
      }
    }

    await supabase
      .from("email_import_runs")
      .update({
        status: "completed",
        completed_at: new Date().toISOString(),
        emails_found: messages.length,
        emails_matched: matchedCount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", runId);

    await supabase
      .from("email_connections")
      .update({
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", connection.id);

    return jsonResponse(200, {
      runId,
      emailsFound: messages.length,
      emailsMatched: matchedCount,
    });
  } catch (error) {
    if (runId) {
      await supabase
        .from("email_import_runs")
        .update({
          status: "failed",
          completed_at: new Date().toISOString(),
          error: error instanceof Error ? error.message : "Unexpected sync failure.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", runId);
    }

    return jsonResponse(500, {
      error: error instanceof Error ? error.message : "Unable to sync Gmail.",
    });
  }
});
