import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import type { Auth } from "./auth";

const SIGN_IN_PATH = "/sign-in";
const CONSENT_PATH = "/consent";
const AUTHORIZE_PATH = "/api/auth/oauth2/authorize";
const CONSENT_ENDPOINT_PATH = "/api/auth/oauth2/consent";
const SIGN_IN_ENDPOINT_PATH = "/api/auth/sign-in/email";
const SIGN_UP_ENDPOINT_PATH = "/api/auth/sign-up/email";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Embed a value in an inline script without letting it close the script tag.
function jsString(value: string): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

const PAGE_HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  // The consent and sign-in pages must never be framed, so another site
  // cannot overlay a hidden Allow button on a signed-in user.
  "content-security-policy": "frame-ancestors 'none'",
  "x-frame-options": "DENY",
  // Keep the signed OAuth query out of any Referer header.
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
};

function htmlPage(title: string, body: string): Response {
  const document = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light dark; }
  body { font-family: system-ui, sans-serif; max-width: 26rem; margin: 3rem auto; padding: 0 1rem; line-height: 1.5; }
  h1 { font-size: 1.35rem; }
  label { display: block; margin-top: 0.9rem; font-weight: 600; }
  input { width: 100%; padding: 0.55rem; margin-top: 0.3rem; box-sizing: border-box; border: 1px solid #8888; border-radius: 6px; }
  button { margin-top: 1.2rem; padding: 0.6rem 1rem; border-radius: 6px; border: 1px solid #8888; cursor: pointer; }
  button.primary { background: #2563eb; color: white; border-color: #2563eb; }
  .row { display: flex; gap: 0.6rem; flex-wrap: wrap; }
  .error { color: #dc2626; min-height: 1.2rem; }
  ul { padding-left: 1.2rem; }
  code { background: #8882; padding: 0.1rem 0.3rem; border-radius: 4px; }
</style>
</head>
<body>
${body}
</body>
</html>`;

  return new Response(document, { headers: PAGE_HEADERS });
}

function redirect(location: string, status = 303): Response {
  return new Response(null, { status, headers: { location, "cache-control": "no-store" } });
}

function errorPage(message: string, status = 400): Response {
  return new Response(
    htmlPage("Sign-in problem", `<h1>Sign-in problem</h1><p>${escapeHtml(message)}</p>`).body,
    { status, headers: PAGE_HEADERS },
  );
}

async function signedQueryIsValid(auth: Auth, oauthQuery: string): Promise<boolean> {
  try {
    // The secret is resolved from the auth instance's own configuration, so a
    // query edited after redirect fails here and never reaches the consent page.
    const { secret } = await auth.$context;
    return await verifyOAuthQueryParams(oauthQuery, secret);
  } catch {
    return false;
  }
}

export async function handleSignIn(request: Request, auth: Auth): Promise<Response> {
  if (request.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET" } });
  }

  const url = new URL(request.url);
  const oauthQuery = url.search.startsWith("?") ? url.search.slice(1) : url.search;
  const session = await auth.api.getSession({ headers: request.headers });

  if (session && oauthQuery !== "") {
    // Already signed in: continue the OAuth request with the signed query.
    return redirect(`${AUTHORIZE_PATH}?${oauthQuery}`);
  }

  if (oauthQuery !== "" && !(await signedQueryIsValid(auth, oauthQuery))) {
    return errorPage("This sign-in link is invalid or has expired. Start again from your AI app.");
  }

  const body = `
<h1>Sign in to Stockroom Notes</h1>
<p>Your AI app is connecting to this server. Sign in with an email and password to continue.</p>
<form id="signin-form">
  <label for="email">Email</label>
  <input id="email" name="email" type="email" autocomplete="username" required>
  <label for="password">Password</label>
  <input id="password" name="password" type="password" autocomplete="current-password" required>
  <label for="name" id="name-row" hidden>Name</label>
  <input id="name" name="name" autocomplete="name" hidden>
  <p class="error" id="error" role="alert"></p>
  <div class="row">
    <button class="primary" type="submit" value="signin">Sign in</button>
    <button type="submit" value="signup" id="signup-button">Create account</button>
  </div>
</form>
<script>
  const oauthQuery = ${jsString(oauthQuery)};
  const form = document.getElementById('signin-form');
  const errorEl = document.getElementById('error');
  const nameInput = document.getElementById('name');
  const nameRow = document.getElementById('name-row');
  const signupButton = document.getElementById('signup-button');
  let mode = 'signin';

  signupButton.addEventListener('click', () => {
    mode = mode === 'signup' ? 'signin' : 'signup';
    const signup = mode === 'signup';
    nameInput.hidden = !signup;
    nameRow.hidden = !signup;
    signupButton.textContent = signup ? 'Cancel' : 'Create account';
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorEl.textContent = '';
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    const name = nameInput.value.trim() || email;
    const path = mode === 'signup' ? '${SIGN_UP_ENDPOINT_PATH}' : '${SIGN_IN_ENDPOINT_PATH}';
    const payload = mode === 'signup' ? { email, password, name } : { email, password };

    try {
      const response = await fetch(path, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const detail = await response.json().catch(() => ({}));
        errorEl.textContent = detail.message || 'Sign-in failed. Check your email and password.';
        return;
      }
    } catch {
      errorEl.textContent = 'Sign-in failed. Check your connection and try again.';
      return;
    }

    if (oauthQuery) {
      window.location.href = '${AUTHORIZE_PATH}?' + oauthQuery;
    } else {
      errorEl.textContent = 'Signed in. Return to your AI app and connect the server again.';
    }
  });
</script>`;

  return htmlPage("Sign in", body);
}

export async function handleConsent(request: Request, auth: Auth): Promise<Response> {
  if (request.method !== "GET") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET" } });
  }

  const url = new URL(request.url);
  const oauthQuery = url.search.startsWith("?") ? url.search.slice(1) : url.search;
  if (oauthQuery === "") {
    return errorPage("No authorization request was found. Start again from your AI app.");
  }
  if (!(await signedQueryIsValid(auth, oauthQuery))) {
    return errorPage("This authorization request is invalid or has expired. Start again from your AI app.");
  }

  const params = new URLSearchParams(oauthQuery);
  const clientId = params.get("client_id");
  if (!clientId) {
    return errorPage("The authorization request has no client. Start again from your AI app.");
  }

  let clientName = "An AI app";
  try {
    const client = await auth.api.getOAuthClientPublic({
      query: { client_id: clientId },
      headers: request.headers,
    });
    if (client && typeof client.client_name === "string" && client.client_name.trim() !== "") {
      clientName = client.client_name;
    }
  } catch {
    // The client may not be readable before sign-in on some clients; use the
    // generic label rather than fail the whole consent page.
  }

  const scopes = (params.get("scope") ?? "").split(" ").filter((scope) => scope !== "");
  const scopeItems =
    scopes.length === 0
      ? "<li>Use the server's tools and read its notes.</li>"
      : scopes.map((scope) => `<li><code>${escapeHtml(scope)}</code></li>`).join("\n");

  const body = `
<h1>Allow ${escapeHtml(clientName)}?</h1>
<p>${escapeHtml(clientName)} is asking to use <strong>Stockroom Notes</strong> on your behalf.</p>
<p>It will be able to:</p>
<ul>${scopeItems}</ul>
<p>It can only reach notes in your company, and only your own notes.</p>
<p class="error" id="error" role="alert"></p>
<div class="row">
  <button class="primary" id="accept">Allow</button>
  <button id="deny">Deny</button>
</div>
<script>
  const oauthQuery = ${jsString(oauthQuery)};
  const errorEl = document.getElementById('error');

  async function decide(accept) {
    errorEl.textContent = '';
    try {
      const response = await fetch('${CONSENT_ENDPOINT_PATH}', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ accept, oauth_query: oauthQuery }),
      });
      const result = await response.json().catch(() => ({}));
      if (result && result.url) {
        window.location.href = result.url;
        return;
      }
      if (!response.ok) {
        errorEl.textContent = result.message || 'The authorization request could not be completed.';
        return;
      }
      errorEl.textContent = 'The authorization request could not be completed.';
    } catch {
      errorEl.textContent = 'The authorization request could not be completed.';
    }
  }

  document.getElementById('accept').addEventListener('click', () => decide(true));
  document.getElementById('deny').addEventListener('click', () => decide(false));
</script>`;

  return htmlPage("Authorize access", body);
}

export async function handleConsentPost(request: Request, auth: Auth): Promise<Response> {
  if (request.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "POST" } });
  }

  let body: { accept?: unknown; oauth_query?: unknown; scope?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return Response.json({ message: "Expected a JSON body." }, { status: 400 });
  }

  if (typeof body.oauth_query !== "string" || typeof body.accept !== "boolean") {
    return Response.json({ message: "Missing accept or oauth_query." }, { status: 400 });
  }

  try {
    const result = await auth.api.oauth2Consent({
      body: {
        accept: body.accept,
        oauth_query: body.oauth_query,
        ...(typeof body.scope === "string" ? { scope: body.scope } : {}),
      },
      headers: request.headers,
      asResponse: false,
    });

    if (result instanceof Response) {
      return result;
    }
    if (result && typeof result === "object" && "url" in result && typeof result.url === "string") {
      return redirect(result.url);
    }
    return Response.json({ message: "The authorization request could not be completed." }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The authorization request was refused.";
    return Response.json({ message }, { status: 400 });
  }
}

export const AUTH_PATHS = {
  signIn: SIGN_IN_PATH,
  consent: CONSENT_PATH,
} as const;
