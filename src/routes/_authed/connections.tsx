import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { LEVEL_OPTIONS, type GrantLevel } from "#/packages/workspace/grant-options";
import { changeConnectionLevel, getConnections, revokeConnection } from "#/packages/workspace/grants.functions";

export const Route = createFileRoute("/_authed/connections")({
    loader: () => getConnections(),
    component: Connections,
});

function Connections() {
    const connections = Route.useLoaderData();
    const router = useRouter();

    async function onLevel(clientId: string, level: GrantLevel) {
        await changeConnectionLevel({ data: { clientId, level } });
        await router.invalidate();
    }

    async function onRevoke(clientId: string, name: string) {
        if (!window.confirm(`Revoke "${name}"? It loses access immediately and must be authorized again.`)) return;
        await revokeConnection({ data: { clientId } });
        await router.invalidate();
    }

    return (
        <main className="mx-auto max-w-2xl space-y-8 p-8">
            <header className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold">Connected apps</h1>
                <Button variant="outline" render={<Link to="/" />}>
                    Home
                </Button>
            </header>

            <section className="space-y-3">
                {connections.length === 0 && (
                    <p className="text-sm text-muted-foreground">No apps are connected yet.</p>
                )}
                {connections.map((c) => (
                    <div key={c.clientId} className="space-y-3 rounded-xl border bg-card p-4 text-card-foreground">
                        <div className="min-w-0">
                            <p className="font-medium">{c.name}</p>
                            <p className="truncate font-mono text-xs text-muted-foreground">{c.clientId}</p>
                        </div>
                        <div className="flex items-center gap-2">
                            <select
                                value={c.level === "none" ? "read" : c.level}
                                onChange={(e) => void onLevel(c.clientId, e.target.value as GrantLevel)}
                                className="min-w-0 flex-1 rounded-md border border-input bg-background px-3 py-2 text-sm"
                            >
                                {LEVEL_OPTIONS.map((o) => (
                                    <option key={o.level} value={o.level}>
                                        {o.title}
                                    </option>
                                ))}
                            </select>
                            <Button
                                type="button"
                                variant="destructive"
                                onClick={() => void onRevoke(c.clientId, c.name)}
                            >
                                Revoke
                            </Button>
                        </div>
                    </div>
                ))}
            </section>
        </main>
    );
}
