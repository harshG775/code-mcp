import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "#/packages/db";
import { userSetting } from "#/packages/db/schema";
import { publish } from "./events";

export const APPROVAL_TIMEOUT_MS = 2 * 60_000;
const MAX_PENDING_PER_USER = 10;

type Pending = {
    id: string;
    userId: string;
    command: string;
    cwd: string;
    createdAt: number;
    decide: (approved: boolean) => void;
};

// Shared across hot reloads so a pending command is never orphaned by a code change.
const store = globalThis as typeof globalThis & { __bashApprovals?: Map<string, Pending> };
const pending = (store.__bashApprovals ??= new Map<string, Pending>());

export async function requiresBashApproval(userId: string): Promise<boolean> {
    const [row] = await db.select().from(userSetting).where(eq(userSetting.userId, userId));
    return row?.requireBashApproval ?? true;
}

export async function setRequireBashApproval(userId: string, value: boolean) {
    await db
        .insert(userSetting)
        .values({ userId, requireBashApproval: value })
        .onConflictDoUpdate({ target: userSetting.userId, set: { requireBashApproval: value } });
}

/** Resolves once the user approves or denies in the web UI, or "timeout" if they don't answer in time. */
export type ApprovalResult = "approved" | "denied" | "timeout" | "cancelled";

/**
 * Resolves once the user approves or denies in the web UI, "timeout" if they don't answer in time, or
 * "cancelled" if the app gave up waiting (so an approval clicked later cannot run an abandoned command).
 */
export function askForApproval(
    userId: string,
    command: string,
    cwd: string,
    signal?: AbortSignal,
): Promise<ApprovalResult> {
    if (listPendingApprovals(userId).length >= MAX_PENDING_PER_USER) {
        return Promise.resolve("denied");
    }
    return new Promise((resolve) => {
        if (signal?.aborted) return resolve("cancelled");
        const id = randomUUID();
        const finish = (result: ApprovalResult) => {
            clearTimeout(timer);
            signal?.removeEventListener("abort", onAbort);
            pending.delete(id);
            publish(userId, { type: "approvals", pending: listPendingApprovals(userId) });
            resolve(result);
        };
        const onAbort = () => finish("cancelled");
        const timer = setTimeout(() => finish("timeout"), APPROVAL_TIMEOUT_MS);
        signal?.addEventListener("abort", onAbort, { once: true });
        pending.set(id, {
            id,
            userId,
            command,
            cwd,
            createdAt: Date.now(),
            decide: (approved) => finish(approved ? "approved" : "denied"),
        });
        publish(userId, { type: "approvals", pending: listPendingApprovals(userId) });
    });
}

export function listPendingApprovals(userId: string) {
    return [...pending.values()]
        .filter((p) => p.userId === userId)
        .map(({ id, command, cwd, createdAt }) => ({ id, command, cwd, createdAt }));
}

export function decideApproval(userId: string, id: string, approved: boolean) {
    const found = pending.get(id);
    if (!found || found.userId !== userId) throw new Error("This request is no longer pending.");
    found.decide(approved);
}
