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
import { isValidSetupToken, SETUP_TOKEN_HEADER } from "#/packages/auth/setup-token";

export const MCP_RESOURCE = `${env.SERVER_URL}/mcp`;

export const auth = betterAuth({
    baseURL: env.SERVER_URL,
    database: drizzleAdapter(db, {
        provider: "sqlite",
        schema: schema,
    }),
    emailAndPassword: { enabled: true },
    databaseHooks: {
        user: {
            create: {
                before: async (user, ctx) => {
                    if (await hasOwner()) {
                        throw new APIError("FORBIDDEN", {
                            message: "Sign-up is closed: an owner account already exists.",
                        });
                    }
                    if (!isValidSetupToken((ctx?.headers ?? ctx?.request?.headers)?.get(SETUP_TOKEN_HEADER))) {
                        throw new APIError("FORBIDDEN", {
                            message: "Invalid setup code. It is printed in the server console.",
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
