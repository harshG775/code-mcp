import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSession } from "#/packages/auth/require-session";
import { getGrantLevel, listConnections, revokeClient, setGrantLevel } from "./grants";

const levelSchema = z.enum(["read", "write", "full"]);

/** Called by the consent page just before the owner authorizes an app. */
export const saveGrant = createServerFn({ method: "POST" })
    .validator(z.object({ clientId: z.string().min(1), level: levelSchema }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        await setGrantLevel(user.id, data.clientId, data.level);
    });

export const getConnections = createServerFn({ method: "GET" }).handler(async () => {
    const { user } = await requireSession();
    return listConnections(user.id);
});

export const changeConnectionLevel = createServerFn({ method: "POST" })
    .validator(z.object({ clientId: z.string().min(1), level: levelSchema }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        if ((await getGrantLevel(user.id, data.clientId)) === "none") throw new Error("This app was revoked.");
        await setGrantLevel(user.id, data.clientId, data.level);
    });

export const revokeConnection = createServerFn({ method: "POST" })
    .validator(z.object({ clientId: z.string().min(1) }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        await revokeClient(user.id, data.clientId);
    });
