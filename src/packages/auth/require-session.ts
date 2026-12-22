import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "#/packages/auth/auth";

export async function requireSession() {
    const session = await auth.api.getSession({ headers: getRequestHeaders() });
    if (!session) throw new Error("Unauthorized");
    return session;
}
