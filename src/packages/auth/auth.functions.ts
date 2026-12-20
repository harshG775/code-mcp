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
