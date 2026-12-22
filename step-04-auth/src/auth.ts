import { betterAuth } from "better-auth";
import { jwt, organization } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import { cimd } from "@better-auth/cimd";
import type { ClientMetadataResourceFetch } from "@better-auth/oauth-provider";
import type { Env } from "./env";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

// Cloudflare Workers cannot resolve-and-pin DNS the way the Node transport in
// `@better-auth/cimd/node` does, so this transport validates the URL and lets
// Workers' own fetch resolve it. It never follows a redirect, and a conditional
// revalidation (304 Not Modified) is passed through as required.
export const fetchClientMetadataResource: ClientMetadataResourceFetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input));
  if (url.protocol !== "https:") {
    throw new Error("Client metadata documents must use HTTPS");
  }
  if (url.username !== "" || url.password !== "") {
    throw new Error("Client metadata documents must not contain credentials");
  }

  const request = input instanceof Request ? new Request(url, input) : new Request(url, init);
  const response = await fetch(request, { redirect: "manual" });
  if (REDIRECT_STATUSES.has(response.status)) {
    throw new Error("Client metadata documents must not redirect");
  }
  return response;
};

export function createAuth(env: Env, baseURL: string) {
  const origin = baseURL.replace(/\/+$/, "");
  const resource = `${origin}/mcp`;

  return betterAuth({
    baseURL: origin,
    secret: env.BETTER_AUTH_SECRET,
    database: env.AUTH_DB,
    // Email and password is the simple sign-in this step shows on its own
    // pages. A client company can later add its identity provider with the SSO
    // plugin without changing how sessions or tokens work.
    emailAndPassword: {
      enabled: true,
    },
    // The JWT plugin's `/token` route would hand the client a session JWT that
    // shares the access token signing key. The MCP resource server does not use
    // it, so turn it off.
    disabledPaths: ["/token"],
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      organization(),
      mcp({
        loginPage: "/sign-in",
        consentPage: "/consent",
        resource,
        // CIMD is the preferred client identity in MCP 2026-07-28. Keep DCR as
        // the fallback for older clients that still require it, as the step
        // asks. Anyone can register a public client, but no tool runs until a
        // person signs in and approves the consent screen.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: "infer",
        // The token carries the company the user is acting for. The role is
        // only a hint here; `/mcp` re-reads membership and role from D1 on
        // every request so a removal or demotion applies immediately.
        customAccessTokenClaims: async ({ user }) => {
          if (!user) {
            return {};
          }
          const membership = await env.AUTH_DB.prepare(
            "SELECT organizationId, role FROM member WHERE userId = ? ORDER BY createdAt ASC LIMIT 1",
          )
            .bind(user.id)
            .first<{ organizationId: string; role: string }>();
          return membership
            ? { orgId: membership.organizationId, role: membership.role }
            : {};
        },
      }),
      cimd({
        fetchClientMetadataResource,
        metadataProfile: "mcp-2026-07-28",
      }),
    ],
    databaseHooks: {
      user: {
        create: {
          // Every new user gets a personal company so they have a tenant from
          // their first request. Creating a second one is a no-op.
          after: async (user, context) => {
            if (!context) {
              return;
            }
            const adapter = context.context.adapter;
            const existing = await adapter.findOne({
              model: "member",
              where: [{ field: "userId", value: user.id }],
            });
            if (existing) {
              return;
            }

            const createdAt = new Date();
            const organizationId = crypto.randomUUID();
            await adapter.create({
              model: "organization",
              data: {
                id: organizationId,
                name: `${user.name}'s company`,
                slug: `personal-${organizationId}`,
                createdAt,
              },
              forceAllowId: true,
            });
            await adapter.create({
              model: "member",
              data: {
                id: crypto.randomUUID(),
                organizationId,
                userId: user.id,
                role: "admin",
                createdAt,
              },
              forceAllowId: true,
            });
          },
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
