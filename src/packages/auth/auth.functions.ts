import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "#/packages/auth/auth";
import { hasOwner } from "#/packages/auth/owner";
import { announceSetupToken } from "#/packages/auth/setup-token";

export const getSession = createServerFn({ method: "GET" }).handler(async () => {
    return auth.api.getSession({ headers: getRequestHeaders() });
});

export const needsOwnerSetup = createServerFn({ method: "GET" }).handler(async () => {
    const needsSetup = !(await hasOwner());
    if (needsSetup) announceSetupToken();
    return needsSetup;
});

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
    await auth.api.signOut({
        headers: getRequestHeaders(),
    });
});

export const getOAuthClientInfo = createServerFn({ method: "GET" })
    .validator((data: { clientId: string }) => data)
    .handler(async ({ data }) => {
        if (!data.clientId) return null;
        try {
            const client = await auth.api.getOAuthClientPublic({
                query: { client_id: data.clientId },
                headers: getRequestHeaders(),
            });
            return { client_name: client.client_name ?? null, logo_uri: client.logo_uri ?? null };
        } catch {
            return null;
        }
    });
