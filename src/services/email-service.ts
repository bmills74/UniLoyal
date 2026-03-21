import * as Linking from "expo-linking";
import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from "@supabase/supabase-js";

import { supabase } from "@/src/lib/supabase";
import {
  EmailCandidate,
  EmailConnection,
  EmailConnectionSummary,
  EmailImportRunSummary,
} from "@/src/types/email";

type EmailConnectionRow = {
  provider: "gmail";
  email_address: string | null;
  status: EmailConnection["status"];
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
};

type EmailImportRunSummaryRow = {
  status: EmailImportRunSummary["status"];
  started_at: string;
  completed_at: string | null;
  emails_found: number;
  emails_matched: number;
  emails_imported: number;
  error: string | null;
};

type EmailConnectionSummaryRow = {
  pendingReview: number;
  ignored: number;
  imported: number;
  latestRun: EmailImportRunSummaryRow | null;
};

type EmailCandidateRow = {
  id: string;
  provider_message_id: string;
  from_address: string | null;
  subject: string | null;
  snippet: string | null;
  received_at: string | null;
  source_hint: string | null;
  import_status: EmailCandidate["importStatus"];
  matched_as_receipt: boolean;
  imported_receipt_id: string | null;
  import_error: string | null;
};

function mapEmailConnection(row: EmailConnectionRow): EmailConnection {
  return {
    provider: row.provider,
    emailAddress: row.email_address,
    status: row.status,
    lastSyncedAt: row.last_synced_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEmailImportRunSummary(row: EmailImportRunSummaryRow): EmailImportRunSummary {
  return {
    status: row.status,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    emailsFound: row.emails_found,
    emailsMatched: row.emails_matched,
    emailsImported: row.emails_imported,
    error: row.error,
  };
}

function mapEmailConnectionSummary(row: EmailConnectionSummaryRow | null | undefined): EmailConnectionSummary {
  return {
    pendingReview: row?.pendingReview ?? 0,
    ignored: row?.ignored ?? 0,
    imported: row?.imported ?? 0,
    latestRun: row?.latestRun ? mapEmailImportRunSummary(row.latestRun) : null,
  };
}

function mapEmailCandidate(row: EmailCandidateRow): EmailCandidate {
  return {
    id: row.id,
    providerMessageId: row.provider_message_id,
    fromAddress: row.from_address,
    subject: row.subject,
    snippet: row.snippet,
    receivedAt: row.received_at,
    sourceHint: row.source_hint,
    importStatus: row.import_status,
    matchedAsReceipt: row.matched_as_receipt,
    importedReceiptId: row.imported_receipt_id,
    importError: row.import_error,
  };
}

async function unwrapFunctionError(error: unknown, fallbackMessage: string) {
  if (error instanceof FunctionsHttpError) {
    try {
      const payload = (await error.context.json()) as { error?: string } | null;

      if (payload?.error) {
        return new Error(payload.error);
      }
    } catch {
      try {
        const responseText = await error.context.text();

        if (responseText) {
          return new Error(`FunctionsHttpError: ${responseText}`);
        }
      } catch {
        // Fall through to the generic function error below.
      }
    }

    return new Error(error.message || fallbackMessage);
  }

  if (error instanceof FunctionsRelayError) {
    const status = typeof error.context?.status === "number" ? ` status ${error.context.status}` : "";
    return new Error(`FunctionsRelayError:${status}`);
  }

  if (error instanceof FunctionsFetchError) {
    const details =
      typeof error.context?.message === "string"
        ? ` ${error.context.message}`
        : error.context
          ? ` ${String(error.context)}`
          : "";
    return new Error(`FunctionsFetchError:${details}`.trim());
  }

  if (error instanceof Error) {
    const errorWithContext = error as Error & { context?: unknown };

    if (errorWithContext.context) {
      return new Error(`${error.name}: ${error.message} ${JSON.stringify(errorWithContext.context)}`);
    }

    return error;
  }

  return new Error(fallbackMessage);
}

async function invokeAuthedFunction<TResponse>(
  name: string,
  body?: Record<string, unknown>,
): Promise<TResponse> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  if (!session?.access_token) {
    throw new Error("No signed-in session available for Gmail actions.");
  }

  const { data, error } = await supabase.functions.invoke(name, {
    body,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
    },
  });

  if (error) {
    throw await unwrapFunctionError(error, `Unable to call ${name}.`);
  }

  return data as TResponse;
}

export const emailService = {
  async getGmailConnectionStatus(): Promise<{
    connection: EmailConnection | null;
    summary: EmailConnectionSummary;
  }> {
    const data = await invokeAuthedFunction<{
      connection?: EmailConnectionRow | null;
      summary?: EmailConnectionSummaryRow | null;
    }>("gmail-connection-status");

    const connection = (data?.connection as EmailConnectionRow | null | undefined) ?? null;
    const summary = mapEmailConnectionSummary(
      (data?.summary as EmailConnectionSummaryRow | null | undefined) ?? null,
    );

    return {
      connection: connection ? mapEmailConnection(connection) : null,
      summary,
    };
  },

  async startGmailOAuth() {
    const redirectTo = Linking.createURL("/account");
    const data = await invokeAuthedFunction<{ authUrl?: string }>("gmail-oauth-start", { redirectTo });

    const authUrl = typeof data?.authUrl === "string" ? data.authUrl : null;

    if (!authUrl) {
      throw new Error("Gmail OAuth did not return an authorization URL.");
    }

    await Linking.openURL(authUrl);
  },

  async disconnectGmail() {
    await invokeAuthedFunction("gmail-disconnect");
  },

  async syncGmail(lookbackDays = 30) {
    return invokeAuthedFunction<{ runId: string; emailsFound: number; emailsMatched: number }>(
      "gmail-sync",
      { lookbackDays },
    );
  },

  async listEmailCandidates(): Promise<EmailCandidate[]> {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError) {
      throw userError;
    }

    if (!user) {
      throw new Error("No signed-in user available for email candidates.");
    }

    const { data, error } = await supabase
      .from("email_messages")
      .select(
        "id, provider_message_id, from_address, subject, snippet, received_at, source_hint, import_status, matched_as_receipt, imported_receipt_id, import_error",
      )
      .eq("user_id", user.id)
      .eq("matched_as_receipt", true)
      .order("received_at", { ascending: false })
      .limit(100);

    if (error) {
      throw error;
    }

    return ((data ?? []) as EmailCandidateRow[]).map(mapEmailCandidate);
  },

  async ignoreEmailCandidate(emailMessageId: string) {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError) {
      throw userError;
    }

    if (!user) {
      throw new Error("No signed-in user available for email candidate updates.");
    }

    const { error } = await supabase
      .from("email_messages")
      .update({
        import_status: "ignored",
        ignored: true,
        updated_at: new Date().toISOString(),
      })
      .eq("id", emailMessageId)
      .eq("user_id", user.id);

    if (error) {
      throw error;
    }
  },

  async importEmailCandidate(emailMessageId: string) {
    return invokeAuthedFunction<{ receiptId: string; imported?: boolean; alreadyImported?: boolean }>(
      "gmail-import-message",
      { emailMessageId },
    );
  },
};
