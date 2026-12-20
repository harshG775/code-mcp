import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import {
    deleteWorkspace,
    getMcpUrl,
    getWorkspace,
    openWorkspace,
    renameWorkspace,
} from "#/packages/workspace/workspace.functions";

export const Route = createFileRoute("/_authed/workspaces/$workspaceId")({
    loader: async ({ params }) => {
        const [workspace, mcpUrl] = await Promise.all([
            getWorkspace({ data: { id: params.workspaceId } }),
            getMcpUrl(),
        ]);
        if (!workspace) throw notFound();
        return { workspace, mcpUrl };
    },
    notFoundComponent: () => (
        <main className="mx-auto max-w-2xl space-y-4 p-8">
            <p>Workspace not found.</p>
            <Button variant="outline" render={<Link to="/workspaces" />}>
                Back to workspaces
            </Button>
        </main>
    ),
    component: WorkspaceDetail,
});

function WorkspaceDetail() {
    const { workspace, mcpUrl } = Route.useLoaderData();
    const router = useRouter();
    const [name, setName] = useState(workspace.name);
    const [error, setError] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    async function onRename(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        try {
            await renameWorkspace({ data: { id: workspace.id, name } });
            await router.invalidate();
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong");
        }
    }

    async function onOpen() {
        await openWorkspace({ data: { id: workspace.id } });
        await router.invalidate();
    }

    async function onDelete() {
        if (!window.confirm(`Delete workspace "${workspace.name}"?`)) return;
        await deleteWorkspace({ data: { id: workspace.id } });
        await router.navigate({ to: "/workspaces" });
    }

    async function copyUrl() {
        await navigator.clipboard.writeText(mcpUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    }

    return (
        <main className="mx-auto max-w-2xl space-y-8 p-8">
            <header className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <h1 className="text-2xl font-semibold">{workspace.name}</h1>
                    {workspace.isActive && (
                        <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                            Active
                        </span>
                    )}
                </div>
                <Button variant="outline" render={<Link to="/workspaces" />}>
                    All workspaces
                </Button>
            </header>

            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-muted-foreground">Folder</dt>
                <dd className="font-mono break-all">{workspace.path}</dd>
                <dt className="text-muted-foreground">Created</dt>
                <dd>{new Date(workspace.createdAt).toLocaleString()}</dd>
                <dt className="text-muted-foreground">ID</dt>
                <dd className="font-mono">{workspace.id}</dd>
            </dl>

            {!workspace.isActive && (
                <Button type="button" onClick={() => void onOpen()}>
                    Open this workspace
                </Button>
            )}

            <section className="space-y-3 rounded-xl border bg-card p-4 text-card-foreground">
                <h2 className="font-medium">Connect Claude</h2>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                    <li>In Claude, add a custom connector with the URL below, once.</li>
                    <li>Sign in here and approve the permissions.</li>
                    <li>Claude works in whichever workspace is Active. Switch it here any time.</li>
                </ol>
                <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 text-sm">
                        {mcpUrl}
                    </code>
                    <Button type="button" variant="outline" onClick={() => void copyUrl()}>
                        {copied ? "Copied" : "Copy"}
                    </Button>
                </div>
            </section>

            <form onSubmit={onRename} className="space-y-3">
                <h2 className="font-medium">Rename</h2>
                <div className="flex gap-2">
                    <input
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        maxLength={80}
                        className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    />
                    <Button type="submit" disabled={!name.trim() || name === workspace.name}>
                        Save
                    </Button>
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
            </form>

            <section className="space-y-2">
                <h2 className="font-medium text-destructive">Danger zone</h2>
                <Button type="button" variant="destructive" onClick={() => void onDelete()}>
                    Delete workspace
                </Button>
            </section>
        </main>
    );
}
