import { eq } from "drizzle-orm";
import { db } from "#/packages/db";
import { activeWorkspace } from "#/packages/db/schema";

/** Looks a workspace up by id, scoped to its owner so one user can never reach another's folder. */
export async function findUserWorkspace(userId: string, workspaceId: string) {
    return (await db.query.workspace.findFirst({ where: { id: workspaceId, userId } })) ?? null;
}

export async function getActiveWorkspace(userId: string) {
    const [row] = await db
        .select({ workspaceId: activeWorkspace.workspaceId })
        .from(activeWorkspace)
        .where(eq(activeWorkspace.userId, userId));
    return row ? findUserWorkspace(userId, row.workspaceId) : null;
}

export async function setActiveWorkspace(userId: string, workspaceId: string) {
    const found = await findUserWorkspace(userId, workspaceId);
    if (!found) throw new Error("Workspace not found.");

    await db
        .insert(activeWorkspace)
        .values({ userId, workspaceId })
        .onConflictDoUpdate({
            target: activeWorkspace.userId,
            set: { workspaceId, updatedAt: new Date() },
        });
    return found;
}
