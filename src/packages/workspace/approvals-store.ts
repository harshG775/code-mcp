import { useSyncExternalStore } from "react";
import { toast } from "sonner";
import { answerApproval, getApprovalState } from "./approvals.functions";
import type { PendingApproval } from "./events";
import { pollWhileNotLive, subscribeLive } from "./live-client";

// One shared list of commands waiting for approval, however many components show it.
const EMPTY: PendingApproval[] = [];
let pending = EMPTY;
const listeners = new Set<() => void>();
let stopFeeds: (() => void) | null = null;

function update(next: PendingApproval[]) {
    const same = next.length === pending.length && next.every((p, i) => p.id === pending[i].id);
    if (same) return;
    pending = next.length > 0 ? next : EMPTY;
    for (const listener of listeners) listener();
}

/** Hides an approval at once, before the server confirms the answer. */
export function removePending(id: string) {
    update(pending.filter((p) => p.id !== id));
}

/** Approves or denies a waiting command, hiding it at once and telling the owner how it went. */
export async function answerPending(id: string, approved: boolean) {
    removePending(id);
    try {
        await answerApproval({ data: { id, approved } });
        toast.success(approved ? "Command approved" : "Command denied");
    } catch {
        toast.error("That request is no longer waiting", {
            description: "It was answered somewhere else, or it timed out.",
        });
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
        const stopLive = subscribeLive((event) => {
            if (event.type === "approvals") update(event.pending);
        });
        // Quick tunnels do not pass server-sent events through, so ask directly when the stream is quiet.
        const stopPolling = pollWhileNotLive(() => {
            void getApprovalState().then(
                (state) => update(state.pending),
                () => undefined,
            );
        }, 2_000);
        stopFeeds = () => {
            stopLive();
            stopPolling();
        };
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
            stopFeeds?.();
            stopFeeds = null;
        }
    };
}

export function usePendingApprovals(): PendingApproval[] {
    return useSyncExternalStore(
        subscribe,
        () => pending,
        () => EMPTY,
    );
}
