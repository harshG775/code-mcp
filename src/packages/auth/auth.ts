import { APIError, betterAuth } from "better-auth";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "#/packages/db";
import { jwt } from "better-auth/plugins";
import { mcp } from "@better-auth/mcp";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import * as schema from "#/packages/db/schema/index";
import { env } from "#/env";
import { hasOwner } from "#/packages/auth/owner";
import { claimOwnerSignup, isValidSetupToken, SETUP_TOKEN_HEADER } from "#/packages/auth/setup-token";

export const MCP_RESOURCE = `${env.SERVER_URL}/mcp`;

export const auth = betterAuth({
    // The public (tunnel) URL: OAuth issuer and MCP resource, so remote AIs must see this one.
    baseURL: env.SERVER_URL,
    // The dashboard is used at localhost, so its sign-in requests must pass the origin check even when
    // baseURL is a tunnel URL. Only this app's own port is trusted: cookies are shared across localhost ports.
    trustedOrigins: [`http://localhost:${env.PORT}`, `http://127.0.0.1:${env.PORT}`],
    database: drizzleAdapter(db, {
        provider: "sqlite",
        schema: schema,
    }),
    emailAndPassword: { enabled: true },
    rateLimit: { enabled: true },
    // Behind the Cloudflare tunnel the real client address is in these headers. Without them every visitor
    // would share one rate-limit bucket, and a stranger could lock the owner out of signing in.
    advanced: {
        ipAddress: { ipAddressHeaders: ["cf-connecting-ip", "x-forwarded-for"] },
        // With an https baseURL, better-auth adds the Secure flag and a __Secure- cookie name. That would sign you out
        // whenever SERVER_URL flips between localhost and a tunnel, and Safari refuses Secure cookies on http://localhost.
        useSecureCookies: false,
    },
    databaseHooks: {
        user: {
            create: {
                before: async (user, ctx) => {
                    // Cheapest checks first, and the claim only after the code is right, so a guesser cannot hold it.
                    if (!isValidSetupToken((ctx?.headers ?? ctx?.request?.headers)?.get(SETUP_TOKEN_HEADER))) {
                        throw new APIError("FORBIDDEN", {
                            message: "Invalid setup code. It is printed in the server console.",
                        });
                    }
                    if (!claimOwnerSignup()) {
                        throw new APIError("CONFLICT", {
                            message: "Another sign-up is in progress. Try again shortly.",
                        });
                    }
                    if (await hasOwner()) {
                        throw new APIError("FORBIDDEN", {
                            message: "Sign-up is closed: an owner account already exists.",
                        });
                    }
                    return { data: user };
                },
            },
        },
    },
    plugins: [
        jwt({ disableSettingJwtHeader: true }),
        mcp({
            loginPage: "/sign-in",
            consentPage: "/consent",
            resource: MCP_RESOURCE,
        }),
        cimd({
            fetchClientMetadataResource,
            metadataProfile: "mcp-2026-07-28",
        }),
        tanstackStartCookies(),
    ],
});
