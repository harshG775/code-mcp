import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Pencil, Plug, Trash2 } from "lucide-react";
import { useState } from "react";
import { CopyButton } from "#/components/copy-button";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "#/components/ui/card";
import { ConnectDialog, DeleteWorkspaceDialog, RenameWorkspaceDialog } from "#/components/workspace-dialogs";
import { getMcpUrl, getWorkspace, openWorkspace } from "#/packages/workspace/workspace.functions";

export const Route = createFileRoute("/_authed/_app/workspaces/$workspaceId")({
    loader: async ({ params }) => {
        const [workspace, mcpUrl] = await Promise.all([
            getWorkspace({ data: { id: params.workspaceId } }),
            getMcpUrl(),
        ]);
        if (!workspace) throw notFound();
        return { workspace, mcpUrl };
    },
    notFoundComponent: () => (
        <div className="flex flex-col items-start gap-4">
            <div className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight">Workspace not found</h1>
                <p className="text-sm text-muted-foreground">It may have been deleted.</p>
            </div>
            <Button variant="outline" render={<Link to="/workspaces" />}>
                <ArrowLeft /> All workspaces
            </Button>
        </div>
    ),
    component: WorkspaceDetail,
});

function WorkspaceDetail() {
    const { workspace, mcpUrl } = Route.useLoaderData();
    const router = useRouter();
    const [renameOpen, setRenameOpen] = useState(false);
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [connectOpen, setConnectOpen] = useState(false);

    async function onOpen() {
        await openWorkspace({ data: { id: workspace.id } });
        await router.invalidate();
    }

    return (
        <div className="space-y-6">
            <Button variant="ghost" size="sm" render={<Link to="/workspaces" />}>
                <ArrowLeft /> All workspaces
            </Button>

            <Card>
                <CardHeader>
                    {workspace.isActive && (
                        <div className="flex items-center gap-2">
                            <span className="size-2.5 rounded-full bg-emerald-500" />
                            <Badge variant="secondary">Active</Badge>
                        </div>
                    )}
                    <CardTitle className="text-2xl font-semibold tracking-tight">{workspace.name}</CardTitle>
                    <CardDescription className="flex items-center gap-2">
                        <span className="min-w-0 truncate font-mono text-sm">{workspace.path}</span>
                        <CopyButton value={workspace.path} label="Copy folder path" />
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
                        <dt className="text-muted-foreground">Added</dt>
                        <dd>{new Date(workspace.createdAt).toLocaleString()}</dd>
                        <dt className="text-muted-foreground">ID</dt>
                        <dd className="font-mono text-xs">{workspace.id}</dd>
                    </dl>
                </CardContent>
                <CardFooter className="flex flex-wrap gap-2">
                    {!workspace.isActive && <Button onClick={() => void onOpen()}>Open this workspace</Button>}
                    <Button variant={workspace.isActive ? "default" : "outline"} onClick={() => setConnectOpen(true)}>
                        <Plug /> Connect Claude
                    </Button>
                    <Button variant="outline" onClick={() => setRenameOpen(true)}>
                        <Pencil /> Rename
                    </Button>
                    <Button variant="destructive" className="ml-auto" onClick={() => setDeleteOpen(true)}>
                        <Trash2 /> Delete
                    </Button>
                </CardFooter>
            </Card>

            <ConnectDialog mcpUrl={mcpUrl} open={connectOpen} onOpenChange={setConnectOpen} />
            <RenameWorkspaceDialog workspace={workspace} open={renameOpen} onOpenChange={setRenameOpen} />
            <DeleteWorkspaceDialog
                workspace={workspace}
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                onDeleted={() => router.navigate({ to: "/workspaces" })}
            />
        </div>
    );
}
