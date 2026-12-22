import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq } from "drizzle-orm";
import { realpath, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { MCP_RESOURCE } from "#/packages/auth/auth";
import { requireSession } from "#/packages/auth/require-session";
import { db } from "#/packages/db";
import { workspace } from "#/packages/db/schema";
import { browseDirectories } from "./browse";
import { findUserWorkspace, getActiveWorkspace, setActiveWorkspace } from "./selection";

const nameSchema = z.string().trim().min(1).max(80);

export const listWorkspaces = createServerFn({ method: "GET" }).handler(async () => {
    const { user } = await requireSession();
    const [workspaces, active] = await Promise.all([
        db.select().from(workspace).where(eq(workspace.userId, user.id)).orderBy(desc(workspace.createdAt)),
        getActiveWorkspace(user.id),
    ]);
    return { workspaces, activeId: active?.id ?? null };
});

export const getCurrentWorkspace = createServerFn({ method: "GET" }).handler(async () => {
    const { user } = await requireSession();
    return getActiveWorkspace(user.id);
});

export const getWorkspace = createServerFn({ method: "GET" })
    .validator(z.object({ id: z.string() }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        const found = await findUserWorkspace(user.id, data.id);
        if (!found) return null;
        const active = await getActiveWorkspace(user.id);
        return { ...found, isActive: active?.id === found.id };
    });

export const openWorkspace = createServerFn({ method: "POST" })
    .validator(z.object({ id: z.string() }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        await setActiveWorkspace(user.id, data.id);
    });

export const createWorkspace = createServerFn({ method: "POST" })
    .validator(z.object({ name: nameSchema.optional(), path: z.string().trim().min(1) }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();

        const folder = await realpath(data.path).catch(() => {
            throw new Error("That folder does not exist on the server.");
        });
        if (!(await stat(folder)).isDirectory()) throw new Error("That path is not a folder.");
        if (folder === path.parse(folder).root || folder === (await realpath(os.homedir()))) {
            throw new Error("Pick a project folder, not a drive root or your whole home folder.");
        }

        const [created] = await db
            .insert(workspace)
            .values({ userId: user.id, name: data.name ?? (path.basename(folder) || folder), path: folder })
            .returning();

        // The first workspace becomes the active one so a fresh setup works straight away.
        if (!(await getActiveWorkspace(user.id))) await setActiveWorkspace(user.id, created.id);
        return created;
    });

export const renameWorkspace = createServerFn({ method: "POST" })
    .validator(z.object({ id: z.string(), name: nameSchema }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        const [updated] = await db
            .update(workspace)
            .set({ name: data.name })
            .where(and(eq(workspace.id, data.id), eq(workspace.userId, user.id)))
            .returning();
        if (!updated) throw new Error("Workspace not found.");
        return updated;
    });

export const deleteWorkspace = createServerFn({ method: "POST" })
    .validator(z.object({ id: z.string() }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        await db.delete(workspace).where(and(eq(workspace.id, data.id), eq(workspace.userId, user.id)));
    });

export const browseFolders = createServerFn({ method: "GET" })
    .validator(z.object({ path: z.string().optional() }))
    .handler(async ({ data }) => {
        await requireSession();
        return browseDirectories(data.path);
    });

export const getMcpUrl = createServerFn({ method: "GET" }).handler(async () => {
    await requireSession();
    return MCP_RESOURCE;
});
