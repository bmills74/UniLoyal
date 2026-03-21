import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createClient } from "jsr:@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL");
const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const googleClientId = Deno.env.get("GOOGLE_CLIENT_ID");
const googleClientSecret = Deno.env.get("GOOGLE_CLIENT_SECRET");

function htmlResponse(status: number, html: string) {
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function getSupabaseAdminClient() {
  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error("Missing Supabase service configuration for gmail-oauth-callback.");
  }

  return createClient(supabaseUrl, supabaseServiceRoleKey);
}

function getFunctionUrl(functionName: string) {
  if (!supabaseUrl) {
    throw new Error("SUPABASE_URL is not configured.");
  }

  return `${supabaseUrl}/functions/v1/${functionName}`;
}

function renderRedirectPage(redirectTo: string, message: string) {
  const safeRedirect = redirectTo.replace(/"/g, "&quot;");

  return `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Receipt Repository</title>
      </head>
      <body style="font-family: sans-serif; padding: 24px;">
        <p>${message}</p>
        <p><a href="${safeRedirect}">Return to the app</a></p>
        <script>
          window.location.replace("${safeRedirect}");
        </script>
      </body>
    </html>
  `;
}

Deno.serve(async (request) => {
  try {
    if (!googleClientId || !googleClientSecret) {
      throw new Error("Google OAuth credentials are not configured.");
    }

    const supabase = getSupabaseAdminClient();
    const url = new URL(request.url);
    const state = url.searchParams.get("state");
    const code = url.searchParams.get("code");
    const oauthError = url.searchParams.get("error");

    if (!state) {
      throw new Error("Missing OAuth state.");
    }

    const { data: oauthState, error: stateError } = await supabase
      .from("gmail_oauth_states")
      .select("id, user_id, redirect_to")
      .eq("state", state)
      .single();

    if (stateError || !oauthState) {
      throw new Error("Gmail OAuth state is invalid or expired.");
    }

    const redirectBase = oauthState.redirect_to;

    if (oauthError) {
      await supabase.from("gmail_oauth_states").delete().eq("id", oauthState.id);
      return htmlResponse(
        400,
        renderRedirectPage(
          `${redirectBase}?gmail=error`,
          "Gmail connection was cancelled or denied.",
        ),
      );
    }

    if (!code) {
      throw new Error("Missing OAuth authorization code.");
    }

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: googleClientId,
        client_secret: googleClientSecret,
        redirect_uri: getFunctionUrl("gmail-oauth-callback"),
        grant_type: "authorization_code",
      }),
    });
    const tokenPayload = await tokenResponse.json();

    if (!tokenResponse.ok) {
      throw new Error(
        typeof tokenPayload?.error_description === "string"
          ? tokenPayload.error_description
          : "Unable to exchange Gmail authorization code.",
      );
    }

    const refreshToken =
      typeof tokenPayload.refresh_token === "string" ? tokenPayload.refresh_token : null;
    const accessToken =
      typeof tokenPayload.access_token === "string" ? tokenPayload.access_token : null;

    if (!accessToken) {
      throw new Error("Gmail OAuth did not return an access token.");
    }

    const profileResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    const profilePayload = await profileResponse.json();

    if (!profileResponse.ok) {
      throw new Error("Unable to fetch Gmail profile.");
    }

    const emailAddress =
      typeof profilePayload.emailAddress === "string" ? profilePayload.emailAddress : null;

    const { data: existingConnection } = await supabase
      .from("email_connections")
      .select("id, refresh_token")
      .eq("user_id", oauthState.user_id)
      .eq("provider", "gmail")
      .maybeSingle();

    const { error: upsertError } = await supabase.from("email_connections").upsert(
      {
        id: existingConnection?.id,
        user_id: oauthState.user_id,
        provider: "gmail",
        email_address: emailAddress,
        refresh_token: refreshToken ?? existingConnection?.refresh_token ?? accessToken,
        scope:
          typeof tokenPayload.scope === "string"
            ? tokenPayload.scope
            : "openid email https://www.googleapis.com/auth/gmail.readonly",
        status: "connected",
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,provider" },
    );

    if (upsertError) {
      throw upsertError;
    }

    await supabase.from("gmail_oauth_states").delete().eq("id", oauthState.id);

    return htmlResponse(
      200,
      renderRedirectPage(
        `${redirectBase}?gmail=connected`,
        "Gmail connected. Returning to the app...",
      ),
    );
  } catch (error) {
    return htmlResponse(
      500,
      renderRedirectPage(
        "receiptrepository://account?gmail=error",
        error instanceof Error ? error.message : "Unable to connect Gmail.",
      ),
    );
  }
});
