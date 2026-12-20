import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Terminal } from "lucide-react";
import { useState } from "react";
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

const LEVEL_ITEMS = LEVEL_OPTIONS.map((o) => ({ value: o.level, label: o.title }));

function ClaudeAccess() {
    const { connections, approvalRequired } = Route.useLoaderData();
    const router = useRouter();
    const [revoking, setRevoking] = useState<{ clientId: string; name: string } | null>(null);

    async function onLevel(clientId: string, level: GrantLevel) {
        await changeConnectionLevel({ data: { clientId, level } });
        await router.invalidate();
    }

    async function onApproval(required: boolean) {
        await setBashApproval({ data: { required } });
        await router.invalidate();
    }

    async function onRevoke() {
        if (!revoking) return;
        await revokeConnection({ data: { clientId: revoking.clientId } });
        setRevoking(null);
        await router.invalidate();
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
                    <div className="rounded-xl border border-dashed px-6 py-12 text-center">
                        <p className="font-medium">No apps connected</p>
                        <p className="text-sm text-muted-foreground">
                            Add the connector URL in Claude, from the Workspaces page, and it shows up here.
                        </p>
                    </div>
                ) : (
                    <div className="rounded-xl border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>App</TableHead>
                                    <TableHead>Can do</TableHead>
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
