import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Folder, MoreHorizontal, Pencil, Plug, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "#/components/copy-button";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "#/components/ui/card";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "#/components/ui/table";
import {
    AddWorkspaceDialog,
    ConnectDialog,
    DeleteWorkspaceDialog,
    RenameWorkspaceDialog,
} from "#/components/workspace-dialogs";
import { getMcpUrl, listWorkspaces, openWorkspace } from "#/packages/workspace/workspace.functions";

export const Route = createFileRoute("/_authed/_app/workspaces/")({
    loader: async () => {
        const [{ workspaces, activeId }, mcpUrl] = await Promise.all([listWorkspaces(), getMcpUrl()]);
        return { workspaces, activeId, mcpUrl };
    },
    component: Workspaces,
});

type Workspace = Awaited<ReturnType<typeof listWorkspaces>>["workspaces"][number];

const formatDate = (value: string | Date) => new Date(value).toLocaleDateString(undefined, { dateStyle: "medium" });

function Workspaces() {
    const { workspaces, activeId, mcpUrl } = Route.useLoaderData();
    const router = useRouter();
    const [renaming, setRenaming] = useState<Workspace | null>(null);
    const [deleting, setDeleting] = useState<Workspace | null>(null);
    const [connectOpen, setConnectOpen] = useState(false);

    const active = workspaces.find((w) => w.id === activeId) ?? null;
    const others = workspaces.filter((w) => w.id !== activeId);

    async function onOpen(w: Workspace) {
        try {
            await openWorkspace({ data: { id: w.id } });
            await router.invalidate();
            toast.success(`Claude is now working in ${w.name}`);
        } catch {
            toast.error("Could not switch workspace", { description: "Try again in a moment." });
        }
    }

    const addButton = (
        <Button>
            <Plus /> Add workspace
        </Button>
    );

    return (
        <div className="space-y-8">
            <header className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                    <h1 className="text-xl font-semibold tracking-tight">Workspaces</h1>
                    <p className="text-sm text-muted-foreground">
                        Claude reads and edits the active workspace. Switch it any time, no reconnecting.
                    </p>
                </div>
                {workspaces.length > 0 && <AddWorkspaceDialog trigger={addButton} />}
            </header>

            {workspaces.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
                    <Folder className="size-8 text-muted-foreground" />
                    <div className="space-y-1">
                        <p className="font-medium">No workspaces yet</p>
                        <p className="text-sm text-muted-foreground">
                            Add a project folder so Claude has somewhere to work.
                        </p>
                    </div>
                    <AddWorkspaceDialog trigger={addButton} />
                </div>
            ) : active ? (
                <Card className="border-primary/25">
                    <CardHeader>
                        <div className="flex items-center gap-2">
                            <span className="size-2.5 rounded-full bg-emerald-500" />
                            <Badge variant="secondary">Active</Badge>
                        </div>
                        <CardTitle className="text-2xl font-semibold tracking-tight">{active.name}</CardTitle>
                        <CardDescription className="flex items-center gap-2">
                            <span className="min-w-0 truncate font-mono text-sm">{active.path}</span>
                            <CopyButton value={active.path} label="Copy folder path" />
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="text-sm text-muted-foreground">
                        Added {formatDate(active.createdAt)}
                    </CardContent>
                    <CardFooter className="flex flex-wrap gap-2">
                        <Button onClick={() => setConnectOpen(true)}>
                            <Plug /> Connect Claude
                        </Button>
                        <Button variant="outline" onClick={() => setRenaming(active)}>
                            <Pencil /> Rename
                        </Button>
                        <Button
                            variant="ghost"
                            render={<Link to="/workspaces/$workspaceId" params={{ workspaceId: active.id }} />}
                        >
                            Details
                        </Button>
                    </CardFooter>
                </Card>
            ) : (
                <Card className="border-dashed">
                    <CardHeader>
                        <CardTitle>No workspace is open</CardTitle>
                        <CardDescription>
                            Claude can't use any tools until you open one. Pick one below.
                        </CardDescription>
                    </CardHeader>
                    <CardFooter>
                        <Button variant="outline" onClick={() => setConnectOpen(true)}>
                            <Plug /> Connect Claude
                        </Button>
                    </CardFooter>
                </Card>
            )}

            {others.length > 0 && (
                <section className="space-y-3">
                    <h2 className="text-sm font-medium">{active ? "Other workspaces" : "All workspaces"}</h2>
                    <div className="rounded-xl border">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Name</TableHead>
                                    <TableHead>Folder</TableHead>
                                    <TableHead>Added</TableHead>
                                    <TableHead className="w-0" />
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {others.map((w) => (
                                    <TableRow key={w.id}>
                                        <TableCell className="font-medium">
                                            <Link
                                                to="/workspaces/$workspaceId"
                                                params={{ workspaceId: w.id }}
                                                className="hover:underline"
                                            >
                                                {w.name}
                                            </Link>
                                        </TableCell>
                                        <TableCell className="max-w-72 truncate font-mono text-xs text-muted-foreground">
                                            {w.path}
                                        </TableCell>
                                        <TableCell className="text-muted-foreground">
                                            {formatDate(w.createdAt)}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center justify-end gap-1">
                                                <Button variant="outline" size="sm" onClick={() => void onOpen(w)}>
                                                    Open
                                                </Button>
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger
                                                        render={
                                                            <Button
                                                                variant="ghost"
                                                                size="icon-sm"
                                                                aria-label={`More actions for ${w.name}`}
                                                            />
                                                        }
                                                    >
                                                        <MoreHorizontal />
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-40">
                                                        <DropdownMenuItem onClick={() => setRenaming(w)}>
                                                            <Pencil /> Rename
                                                        </DropdownMenuItem>
                                                        <DropdownMenuSeparator />
                                                        <DropdownMenuItem
                                                            variant="destructive"
                                                            onClick={() => setDeleting(w)}
                                                        >
                                                            <Trash2 /> Delete
                                                        </DropdownMenuItem>
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </div>
                </section>
            )}

            <ConnectDialog mcpUrl={mcpUrl} open={connectOpen} onOpenChange={setConnectOpen} />
            {renaming && (
                <RenameWorkspaceDialog workspace={renaming} open onOpenChange={(open) => !open && setRenaming(null)} />
            )}
            {deleting && (
                <DeleteWorkspaceDialog
                    workspace={deleting}
                    open
                    onOpenChange={(open) => !open && setDeleting(null)}
                    onDeleted={() => setDeleting(null)}
                />
            )}
        </div>
    );
}
