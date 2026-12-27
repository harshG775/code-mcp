import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { api } from "#/api";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
    const status = useQuery({
        queryKey: ["status"],
        queryFn: async () => {
            const response = await api.api.status.$get();
            if (!response.ok) throw new Error(`The server answered ${response.status}.`);
            return response.json();
        },
    });

    return (
        <main className="mx-auto max-w-2xl p-8">
            <h1 className="text-2xl font-semibold">Remote Harness</h1>
            {status.isPending && <p className="mt-4 text-muted-foreground">Loading…</p>}
            {status.isError && (
                <p className="mt-4 text-destructive">
                    Cannot reach the server. Start it with <code>pnpm start</code>, then reload.
                </p>
            )}
            {status.data && (
                <dl className="mt-6 space-y-4">
                    <div>
                        <dt className="text-sm text-muted-foreground">Workspace</dt>
                        <dd className="break-all">{status.data.workspace}</dd>
                    </div>
                    <div>
                        <dt className="text-sm text-muted-foreground">Permissions</dt>
                        <dd>{status.data.permissions}</dd>
                    </div>
                </dl>
            )}
        </main>
    );
}
