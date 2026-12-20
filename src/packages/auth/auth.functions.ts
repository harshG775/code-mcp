import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "#/packages/auth/auth";
import { hasOwner } from "#/packages/auth/owner";

export const getSession = createServerFn({ method: "GET" }).handler(async () => {
    return auth.api.getSession({ headers: getRequestHeaders() });
});

export const needsOwnerSetup = createServerFn({ method: "GET" }).handler(async () => {
    return !(await hasOwner());
});

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
    await auth.api.signOut({
        headers: getRequestHeaders(),
    });
});

/** Public display info for an OAuth client (name and logo), for the consent screen. */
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
