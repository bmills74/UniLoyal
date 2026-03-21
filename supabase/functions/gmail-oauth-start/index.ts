import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const googleClientId = Deno.env.get("GOOGLE_CLIENT_ID");

function jsonResponse(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function getSupabaseAdminClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing Supabase service configuration for gmail-oauth-start.");
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey);
}

function getFunctionUrl(functionName: string) {
  if (!supabaseUrl) {
    throw new Error("SUPABASE_URL is not configured.");
  }

  return `${supabaseUrl}/functions/v1/${functionName}`;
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
    throw new Error("Unable to verify the signed-in user for Gmail connection.");
  }

  return data.user;
}

Deno.serve(async (request) => {
  if (request.method !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  try {
    if (!googleClientId) {
      throw new Error("GOOGLE_CLIENT_ID is not configured.");
    }

    const supabase = getSupabaseAdminClient();
    const user = await requireAuthenticatedUser(supabase, request);
    const body = await request.json().catch(() => ({}));
    const redirectTo =
      typeof body?.redirectTo === "string" && body.redirectTo.trim()
        ? body.redirectTo.trim()
        : "receiptrepository://account";
    const state = crypto.randomUUID();
    const callbackUrl = getFunctionUrl("gmail-oauth-callback");

    const { error } = await supabase.from("gmail_oauth_states").insert({
      state,
      user_id: user.id,
      redirect_to: redirectTo,
    });

    if (error) {
      throw error;
    }

    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", googleClientId);
    authUrl.searchParams.set("redirect_uri", callbackUrl);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", "consent");
    authUrl.searchParams.set("scope", [
      "openid",
      "email",
      "https://www.googleapis.com/auth/gmail.readonly",
    ].join(" "));
    authUrl.searchParams.set("state", state);

    return jsonResponse(200, {
      authUrl: authUrl.toString(),
    });
  } catch (error) {
    return jsonResponse(500, {
      error: error instanceof Error ? error.message : "Unable to start Gmail OAuth.",
    });
  }
});
