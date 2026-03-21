import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getSupabaseAdminClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing Supabase service configuration for gmail-connection-status.");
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
    throw new Error("Unable to verify the signed-in user for Gmail status.");
  }

  return data.user;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  try {
    const supabase = getSupabaseAdminClient();
    const user = await requireAuthenticatedUser(supabase, request);

    const { data, error } = await supabase
      .from("email_connections")
      .select("provider, email_address, status, last_synced_at, created_at, updated_at")
      .eq("user_id", user.id)
      .eq("provider", "gmail")
      .maybeSingle();

    if (error) {
      throw error;
    }

    const [{ data: messageCounts, error: messageCountsError }, { data: latestRun, error: latestRunError }] =
      await Promise.all([
        supabase
          .from("email_messages")
          .select("import_status, ignored", { count: "exact" })
          .eq("user_id", user.id),
        supabase
          .from("email_import_runs")
          .select("status, started_at, completed_at, emails_found, emails_matched, emails_imported, error")
          .eq("user_id", user.id)
          .eq("provider", "gmail")
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

    if (messageCountsError) {
      throw messageCountsError;
    }

    if (latestRunError) {
      throw latestRunError;
    }

    const counts = (messageCounts ?? []).reduce(
      (accumulator, message) => {
        if (message.ignored || message.import_status === "ignored") {
          accumulator.ignored += 1;
        } else if (message.import_status === "imported") {
          accumulator.imported += 1;
        } else if (message.import_status === "pending_review") {
          accumulator.pendingReview += 1;
        }

        return accumulator;
      },
      {
        pendingReview: 0,
        ignored: 0,
        imported: 0,
      },
    );

    return jsonResponse(200, {
      connection: data,
      summary: {
        ...counts,
        latestRun,
      },
    });
  } catch (error) {
    return jsonResponse(500, {
      error: error instanceof Error ? error.message : "Unable to load Gmail connection status.",
    });
  }
});
