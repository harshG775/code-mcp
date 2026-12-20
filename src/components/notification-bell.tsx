import { Bell } from "lucide-react";
import { Button } from "#/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "#/components/ui/popover";
import { Switch } from "#/components/ui/switch";
import { setSoundOn, showHidden, useNotificationPermission, useSoundOn } from "#/packages/workspace/approval-alerts";
import { answerPending, usePendingApprovals } from "#/packages/workspace/approvals-store";

const folderName = (cwd: string) => cwd.split(/[\\/]/).filter(Boolean).pop() ?? cwd;

/** The bell in the header: commands waiting for approval, and how the owner wants to be alerted. */
export function NotificationBell() {
    const pending = usePendingApprovals();
    const soundOn = useSoundOn();
    const { permission, request } = useNotificationPermission();
    const count = pending.length;

    return (
        <Popover>
            <PopoverTrigger
                render={
                    <Button
                        variant="ghost"
                        size="icon"
                        className="relative"
                        aria-label={count > 0 ? `Approvals, ${count} waiting` : "Approvals"}
                    />
                }
            >
                <Bell className={count > 0 ? "text-amber-600" : undefined} />
                {count > 0 && (
                    <span className="absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded-full bg-amber-500 text-[10px] leading-none font-semibold text-white tabular-nums">
                        {count > 9 ? "9+" : count}
                    </span>
                )}
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 gap-3">
                <p className="font-medium">Approvals</p>

                {count === 0 ? (
                    <p className="text-sm text-muted-foreground">
                        Nothing is waiting. When Claude wants to run a command, it shows up here and you get an alert.
                    </p>
                ) : (
                    <ul className="max-h-80 space-y-3 overflow-y-auto">
                        {pending.map((p) => (
                            <li key={p.id} className="space-y-2 rounded-lg border p-2.5">
                                <p className="truncate text-xs text-muted-foreground" title={p.cwd}>
                                    In {folderName(p.cwd)}
                                </p>
                                <pre className="max-h-24 overflow-auto rounded-md bg-muted p-2 font-mono text-xs break-all whitespace-pre-wrap">
                                    <span className="text-muted-foreground select-none">$ </span>
                                    {showHidden(p.command)}
                                </pre>
                                <div className="flex gap-2">
                                    <Button size="sm" onClick={() => void answerPending(p.id, true)}>
                                        Approve
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => void answerPending(p.id, false)}>
                                        Deny
                                    </Button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

                <div className="space-y-3 border-t pt-3">
                    <label className="flex items-center justify-between gap-3 text-sm">
                        Play a chime
                        <Switch checked={soundOn} onCheckedChange={setSoundOn} />
                    </label>
                    {permission !== "unsupported" && (
                        <div className="flex items-center justify-between gap-3 text-sm">
                            <span>
                                Desktop alerts
                                {permission === "denied" && (
                                    <span className="block text-xs text-muted-foreground">
                                        Blocked. Allow notifications for this site in your browser settings.
                                    </span>
                                )}
                            </span>
                            {permission === "granted" && <span className="text-xs text-muted-foreground">On</span>}
                            {permission === "default" && (
                                <Button size="sm" variant="outline" onClick={() => void request()}>
                                    Turn on
                                </Button>
                            )}
                        </div>
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
