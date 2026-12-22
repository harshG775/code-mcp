import type { ToolCallStatus } from "#/packages/db/schema";

export type ToolCallEvent = {
    id: string;
    workspaceId: string | null;
    workspaceName: string | null;
    clientName: string;
    tool: string;
    target: string;
    status: ToolCallStatus;
    error: string | null;
    startedAt: number;
    durationMs: number | null;
};

/** How long a command waits for an answer before it is denied. Shared so the card can show a countdown. */
export const APPROVAL_TIMEOUT_MS = 2 * 60_000;

export type PendingApproval = { id: string; command: string; cwd: string; createdAt: number };

export type LiveEvent = { type: "tool_call"; call: ToolCallEvent } | { type: "approvals"; pending: PendingApproval[] };

type Listener = (event: LiveEvent) => void;

// Shared across hot reloads, like the approval store.
const store = globalThis as typeof globalThis & { __liveListeners?: Map<string, Set<Listener>> };
const listeners = (store.__liveListeners ??= new Map<string, Set<Listener>>());

/** Sends an event to every open browser tab of this user (see /api/events). */
export function publish(userId: string, event: LiveEvent) {
    for (const listener of listeners.get(userId) ?? []) listener(event);
}

export function subscribe(userId: string, listener: Listener): () => void {
    const set = listeners.get(userId) ?? new Set<Listener>();
    set.add(listener);
    listeners.set(userId, set);
    return () => {
        set.delete(listener);
        if (set.size === 0) listeners.delete(userId);
    };
}
