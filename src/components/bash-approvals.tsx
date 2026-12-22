import { Bell, ShieldQuestion } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "#/components/ui/card";
import {
    showHidden,
    useApprovalAlerts,
    useNotificationPermission,
    useSoundOn,
} from "#/packages/workspace/approval-alerts";
import { answerPending, usePendingApprovals } from "#/packages/workspace/approvals-store";
import { APPROVAL_TIMEOUT_MS } from "#/packages/workspace/events";

const folderName = (cwd: string) => cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd;

/** A bar that empties as the request runs out of time, so the owner knows how long is left. */
function TimeLeft({ createdAt }: { createdAt: number }) {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const tick = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(tick);
    }, []);

    const left = Math.max(0, createdAt + APPROVAL_TIMEOUT_MS - now);
    const seconds = Math.ceil(left / 1000);

    return (
        <div className="space-y-1.5">
            <div className="h-1 overflow-hidden rounded-full bg-muted">
                <div
                    className="h-full rounded-full bg-amber-500 transition-[width] duration-1000 ease-linear"
                    style={{ width: `${Math.min(100, (left / APPROVAL_TIMEOUT_MS) * 100)}%` }}
                />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">
                Denied automatically in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
            </p>
        </div>
    );
}

/** Shows commands Claude is waiting to run, on every signed-in page, so they can be approved or denied. */
export function BashApprovals() {
    const pending = usePendingApprovals();
    const soundOn = useSoundOn();
    const { permission, request } = useNotificationPermission();

    useApprovalAlerts(pending, soundOn);

    if (pending.length === 0) return null;

    return (
        <section
            aria-label="Commands waiting for your approval"
            aria-live="assertive"
            className="fixed right-4 bottom-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3"
        >
            {pending.length > 1 && (
                <div className="flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-sm shadow-lg">
                    <span className="font-medium">{pending.length} commands waiting</span>
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => pending.forEach((p) => void answerPending(p.id, false))}
                    >
                        Deny all
                    </Button>
                </div>
            )}

            {pending.map((p) => (
                <Card key={p.id} className="border-amber-500/50 shadow-lg ring-2 ring-amber-500/20">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <ShieldQuestion className="size-4 text-amber-600" /> Claude wants to run a command
                        </CardTitle>
                        <CardDescription className="truncate" title={p.cwd}>
                            In <span className="font-medium text-foreground">{folderName(p.cwd)}</span>
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <pre className="max-h-72 overflow-auto rounded-md border bg-muted p-2.5 font-mono text-xs break-all whitespace-pre-wrap">
                            <span className="text-muted-foreground select-none">$ </span>
                            {showHidden(p.command)}
                        </pre>
                        {(p.command.includes("\n") || p.command.length > 200) && (
                            <p className="text-xs text-muted-foreground">
                                {p.command.split("\n").length} lines, {p.command.length} characters. Scroll to read all
                                of it before you approve.
                            </p>
                        )}
                        <TimeLeft createdAt={p.createdAt} />
                    </CardContent>
                    <CardFooter className="gap-2">
                        <Button type="button" onClick={() => void answerPending(p.id, true)}>
                            Approve
                        </Button>
                        <Button type="button" variant="outline" onClick={() => void answerPending(p.id, false)}>
                            Deny
                        </Button>
                    </CardFooter>
                </Card>
            ))}

            {permission === "default" && (
                <div className="flex justify-end rounded-lg border bg-background px-2 py-1 shadow-lg">
                    <Button type="button" variant="ghost" size="xs" onClick={() => void request()}>
                        <Bell /> Get desktop alerts
                    </Button>
                </div>
            )}
        </section>
    );
}
