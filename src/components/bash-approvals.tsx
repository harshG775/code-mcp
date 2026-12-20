import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "#/components/ui/card";
import { answerApproval, getApprovalState } from "#/packages/workspace/approvals.functions";

/** Makes invisible characters (control, zero-width, bidi overrides) visible so they cannot disguise a command. */
function showHidden(text: string): string {
    return text.replace(/[\p{Cc}\p{Cf}]/gu, (c) =>
        c === "\n" || c === "\t" ? c : `<U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}>`,
    );
}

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
                <Card key={p.id} className="shadow-lg">
                    <CardHeader>
                        <CardTitle>Claude wants to run a command</CardTitle>
                        <CardDescription className="truncate font-mono text-xs">in {p.cwd}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2">
                        <pre className="max-h-72 overflow-auto rounded-md border bg-muted p-2 font-mono text-xs break-all whitespace-pre-wrap">
                            {showHidden(p.command)}
                        </pre>
                        <p className="text-xs text-muted-foreground">
                            {p.command.split("\n").length} lines, {p.command.length} characters. Scroll to read all of
                            it.
                        </p>
                    </CardContent>
                    <CardFooter className="gap-2">
                        <Button type="button" onClick={() => void answer(p.id, true)}>
                            Approve
                        </Button>
                        <Button type="button" variant="outline" onClick={() => void answer(p.id, false)}>
                            Deny
                        </Button>
                    </CardFooter>
                </Card>
            ))}
        </div>
    );
}
