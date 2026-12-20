import { and, eq, max } from "drizzle-orm";
import { db } from "#/packages/db";
import {
    clientGrant,
    oauthAccessToken,
    oauthClient,
    oauthConsent,
    oauthRefreshToken,
    toolCall,
} from "#/packages/db/schema";
import type { AccessLevel } from "#/packages/db/schema";

/** What a connected app may do. A connection that predates grants keeps full access until the owner changes it. */
export async function getGrantLevel(userId: string, clientId: string): Promise<AccessLevel> {
    const [row] = await db
        .select({ level: clientGrant.level })
        .from(clientGrant)
        .where(and(eq(clientGrant.userId, userId), eq(clientGrant.clientId, clientId)));
    return row?.level ?? "full";
}

export async function setGrantLevel(userId: string, clientId: string, level: AccessLevel) {
    await db
        .insert(clientGrant)
        .values({ userId, clientId, level })
        .onConflictDoUpdate({
            target: [clientGrant.userId, clientGrant.clientId],
            set: { level, updatedAt: new Date() },
        });
}

/** Cuts the app off at once (every /mcp call checks the grant) and removes what lets it get new tokens. */
export async function revokeClient(userId: string, clientId: string) {
    await setGrantLevel(userId, clientId, "none");
    await db
        .delete(oauthRefreshToken)
        .where(and(eq(oauthRefreshToken.userId, userId), eq(oauthRefreshToken.clientId, clientId)));
    await db
        .delete(oauthAccessToken)
        .where(and(eq(oauthAccessToken.userId, userId), eq(oauthAccessToken.clientId, clientId)));
    await db.delete(oauthConsent).where(and(eq(oauthConsent.userId, userId), eq(oauthConsent.clientId, clientId)));
}

export async function listConnections(userId: string) {
    const consents = await db
        .select({ clientId: oauthConsent.clientId, name: oauthClient.name, updatedAt: oauthConsent.updatedAt })
        .from(oauthConsent)
        .innerJoin(oauthClient, eq(oauthClient.clientId, oauthConsent.clientId))
        .where(eq(oauthConsent.userId, userId));

    const used = await db
        .select({ clientId: toolCall.clientId, lastUsed: max(toolCall.startedAt) })
        .from(toolCall)
        .where(eq(toolCall.userId, userId))
        .groupBy(toolCall.clientId);
    const lastUsed = new Map(used.map((row) => [row.clientId, row.lastUsed]));

    // An app can have several consent rows (one per past authorization); show it once.
    const latest = new Map(consents.map((c) => [c.clientId, c]));
    return Promise.all(
        [...latest.values()].map(async (c) => ({
            clientId: c.clientId,
            name: c.name ?? c.clientId,
            connectedAt: c.updatedAt,
            lastUsedAt: lastUsed.get(c.clientId) ?? null,
            level: await getGrantLevel(userId, c.clientId),
        })),
    );
}
