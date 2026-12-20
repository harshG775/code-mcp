import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { answerApproval, getApprovalState } from "#/packages/workspace/approvals.functions";

type Pending = Awaited<ReturnType<typeof getApprovalState>>["pending"];

/** Shows commands Claude is waiting to run, on every signed-in page, so they can be approved or denied. */
export function BashApprovals() {
    const [pending, setPending] = useState<Pending>([]);

    useEffect(() => {
        let active = true;
        async function poll() {
            if (document.visibilityState !== "visible") return;
            try {
                const state = await getApprovalState();
                if (active) setPending(state.pending);
            } catch {
                // Signed out or server restarting: the next poll tries again.
            }
        }
        void poll();
        const timer = setInterval(() => void poll(), 1500);
        return () => {
            active = false;
            clearInterval(timer);
        };
    }, []);

    async function answer(id: string, approved: boolean) {
        setPending((list) => list.filter((p) => p.id !== id));
        await answerApproval({ data: { id, approved } }).catch(() => undefined);
    }

    if (pending.length === 0) return null;

    return (
        <div className="fixed right-4 bottom-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3">
            {pending.map((p) => (
                <div key={p.id} className="space-y-3 rounded-xl border bg-card p-4 text-card-foreground shadow-lg">
                    <p className="text-sm font-medium">Claude wants to run a command</p>
                    <pre className="max-h-40 overflow-auto rounded-md border bg-muted p-2 font-mono text-xs break-all whitespace-pre-wrap">
                        {p.command}
                    </pre>
                    <p className="truncate font-mono text-xs text-muted-foreground">in {p.cwd}</p>
                    <div className="flex gap-2">
                        <Button type="button" onClick={() => void answer(p.id, true)}>
                            Approve
                        </Button>
                        <Button type="button" variant="outline" onClick={() => void answer(p.id, false)}>
                            Deny
                        </Button>
                    </div>
                </div>
            ))}
        </div>
    );
}
