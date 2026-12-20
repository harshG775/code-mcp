import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Folder } from "lucide-react";
import { useState } from "react";
import { FolderPicker } from "#/components/folder-picker";
import { Button } from "#/components/ui/button";
import { createWorkspace, listWorkspaces, openWorkspace } from "#/packages/workspace/workspace.functions";

export const Route = createFileRoute("/_authed/workspaces/")({
    loader: () => listWorkspaces(),
    component: Workspaces,
});

function Workspaces() {
    const { workspaces, activeId } = Route.useLoaderData();
    const router = useRouter();
    const [path, setPath] = useState("");
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    async function onOpen(id: string) {
        await openWorkspace({ data: { id } });
        await router.invalidate();
    }

    async function onCreate(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        setPending(true);
        try {
            const created = await createWorkspace({ data: { path, name: name.trim() || undefined } });
            await router.navigate({ to: "/workspaces/$workspaceId", params: { workspaceId: created.id } });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Something went wrong");
            setPending(false);
        }
    }

    return (
        <main className="mx-auto max-w-2xl space-y-8 p-8">
            <header className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold">Workspaces</h1>
                <Button variant="outline" render={<Link to="/" />}>
                    Home
                </Button>
            </header>

            <section className="space-y-2">
                {workspaces.length === 0 && (
                    <p className="text-sm text-muted-foreground">No workspaces yet. Add a folder below.</p>
                )}
                {workspaces.map((w) => (
                    <div
                        key={w.id}
                        className="flex items-center gap-3 rounded-xl border bg-card p-4 text-card-foreground"
                    >
                        <Link
                            to="/workspaces/$workspaceId"
                            params={{ workspaceId: w.id }}
                            className="flex min-w-0 flex-1 items-center gap-3 hover:underline"
                        >
                            <Folder className="size-5 shrink-0 text-muted-foreground" />
                            <div className="min-w-0">
                                <p className="font-medium">{w.name}</p>
                                <p className="truncate font-mono text-xs text-muted-foreground">{w.path}</p>
                            </div>
                        </Link>
                        {w.id === activeId ? (
                            <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">
                                Active
                            </span>
                        ) : (
                            <Button type="button" variant="outline" size="sm" onClick={() => void onOpen(w.id)}>
                                Open
                            </Button>
                        )}
                    </div>
                ))}
            </section>

            <form onSubmit={onCreate} className="space-y-4 rounded-xl border bg-card p-4 text-card-foreground">
                <h2 className="font-medium">Add a workspace</h2>
                <FolderPicker value={path} onChange={setPath} />
                <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Name (defaults to the folder name)"
                    maxLength={80}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                />
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" disabled={pending || !path}>
                    {pending ? "Adding..." : "Add workspace"}
                </Button>
            </form>
        </main>
    );
}
