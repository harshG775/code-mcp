import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Terminal } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "#/components/ui/select";
import { Switch } from "#/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#/components/ui/table";
import { getApprovalState, setBashApproval } from "#/packages/workspace/approvals.functions";
import { LEVEL_OPTIONS, type GrantLevel } from "#/packages/workspace/grant-options";
import { changeConnectionLevel, getConnections, revokeConnection } from "#/packages/workspace/grants.functions";

export const Route = createFileRoute("/_authed/_app/connections")({
    loader: async () => {
        const [connections, approval] = await Promise.all([getConnections(), getApprovalState()]);
        return { connections, approvalRequired: approval.required };
    },
    component: ClaudeAccess,
});

function timeAgo(ms: number) {
    const seconds = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (seconds < 60) return "Just now";
    const units: [number, string][] = [
        [60, "minute"],
        [60, "hour"],
        [24, "day"],
    ];
    let value = seconds / 60;
    let unit = "minute";
    for (const [size, name] of units.slice(1)) {
        if (value < size) break;
        value /= size;
        unit = name;
    }
    const n = Math.floor(value);
    return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

const LEVEL_ITEMS = LEVEL_OPTIONS.map((o) => ({ value: o.level, label: o.title }));

function ClaudeAccess() {
    const { connections, approvalRequired } = Route.useLoaderData();
    const router = useRouter();
    const [revoking, setRevoking] = useState<{ clientId: string; name: string } | null>(null);

    async function onLevel(clientId: string, level: GrantLevel) {
        try {
            await changeConnectionLevel({ data: { clientId, level } });
            await router.invalidate();
            toast.success("Access updated", { description: "It applies to the next thing Claude does." });
        } catch {
            toast.error("Could not change access", { description: "This app may have been revoked." });
            await router.invalidate();
        }
    }

    async function onApproval(required: boolean) {
        await setBashApproval({ data: { required } });
        await router.invalidate();
        toast.success(required ? "Claude will ask before running commands" : "Claude can run commands without asking");
    }

    async function onRevoke() {
        if (!revoking) return;
        await revokeConnection({ data: { clientId: revoking.clientId } });
        setRevoking(null);
        await router.invalidate();
        toast.success(`${revoking.name} was revoked`);
    }

    return (
        <div className="space-y-8">
            <header className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight">Claude access</h1>
                <p className="text-sm text-muted-foreground">
                    Choose what connected apps can do, and stop one at any time.
                </p>
            </header>

            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Terminal className="size-4" /> Approve shell commands
                    </CardTitle>
                    <CardDescription>
                        {approvalRequired
                            ? "Claude waits for your OK before each command. A card appears on any page of this site."
                            : "Claude runs commands without asking. Turn this on for projects you don't fully trust."}
                    </CardDescription>
                    <CardAction>
                        <Switch
                            checked={approvalRequired}
                            onCheckedChange={(checked) => void onApproval(checked)}
                            aria-label="Approve shell commands"
                        />
                    </CardAction>
                </CardHeader>
            </Card>

            <section className="space-y-3">
                <h2 className="text-sm font-medium">Connected apps</h2>
                {connections.length === 0 ? (
                    <div className="space-y-4 rounded-xl border border-dashed px-6 py-10">
                        <div className="space-y-1 text-center">
                            <p className="font-medium">No apps connected yet</p>
                            <p className="text-sm text-muted-foreground">Connecting takes about a minute.</p>
                        </div>
                        <ol className="mx-auto max-w-md list-decimal space-y-2 pl-5 text-sm">
                            <li>
                                On the Workspaces page, choose <strong>Connect Claude</strong> and copy the connector
                                URL.
                            </li>
                            <li>
                                In Claude, open Settings, then Connectors, and add a custom connector with that URL.
                            </li>
                            <li>Pick what Claude may do, then allow it. It appears here.</li>
                        </ol>
                        <div className="flex justify-center">
                            <Button variant="outline" render={<Link to="/workspaces" />}>
                                Go to Workspaces
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-xl border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>App</TableHead>
                                    <TableHead>Can do</TableHead>
                                    <TableHead>Last used</TableHead>
                                    <TableHead className="w-0" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {connections.map((c) => (
                                    <TableRow key={c.clientId}>
                                        <TableCell>
                                            <p className="font-medium">{c.name}</p>
                                            <p className="max-w-72 truncate font-mono text-xs text-muted-foreground">
                                                {c.clientId}
                                            </p>
                                        </TableCell>
                                        <TableCell>
                                            <Select
                                                items={LEVEL_ITEMS}
                                                value={c.level === "none" ? "read" : c.level}
                                                onValueChange={(value) =>
                                                    value && void onLevel(c.clientId, value as GrantLevel)
                                                }
                                            >
                                                <SelectTrigger className="w-52" aria-label={`Access for ${c.name}`}>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {LEVEL_ITEMS.map((item) => (
                                                        <SelectItem key={item.value} value={item.value}>
                                                            {item.label}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </TableCell>
                                        <TableCell className="text-sm text-muted-foreground">
                                            {c.lastUsedAt ? (
                                                <span title={new Date(c.lastUsedAt).toLocaleString()}>
                                                    {timeAgo(new Date(c.lastUsedAt).getTime())}
                                                </span>
                                            ) : (
                                                "Not used yet"
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                variant="destructive"
                                                size="sm"
                                                onClick={() => setRevoking({ clientId: c.clientId, name: c.name })}
                                            >
                                                Revoke
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                )}
            </section>

            <AlertDialog open={revoking !== null} onOpenChange={(open) => !open && setRevoking(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Revoke "{revoking?.name}"?</AlertDialogTitle>
                        <AlertDialogDescription>
                            It loses access immediately. To use it again you will need to authorize it from scratch.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => void onRevoke()}>
                            Revoke access
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
