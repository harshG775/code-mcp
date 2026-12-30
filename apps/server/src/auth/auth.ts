import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { mcp } from "@better-auth/mcp";
import { db } from "@remote-harness/db";
import * as schema from "@remote-harness/db/schema";
import { betterAuth } from "better-auth";
import { jwt } from "better-auth/plugins";
import { ownerSignIn } from "./owner-sign-in";
import { authSecret } from "./secret";

export function createAuth(appUrl: string) {
    const allowDcr = process.env.OAUTH_ALLOW_DCR === "1";
    return betterAuth({
        baseURL: appUrl,
        secret: authSecret(),
        database: drizzleAdapter(db, { provider: "sqlite", schema }),
        rateLimit: { enabled: true },
        disabledPaths: ["/token"],
        plugins: [
            ownerSignIn(),
            jwt({ disableSettingJwtHeader: true }),
            mcp({
                loginPage: "/sign-in",
                consentPage: "/consent",
                resource: `${appUrl}/mcp`,
                allowDynamicClientRegistration: allowDcr,
                allowUnauthenticatedClientRegistration: allowDcr,
                clientRegistrationDefaultApplicationType: "infer",
            }),
            cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
        ],
    });
}

export type Auth = ReturnType<typeof createAuth>;
