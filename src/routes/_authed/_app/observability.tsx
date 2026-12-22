import { createFileRoute } from "@tanstack/react-router";
import { ActivityFeed } from "#/components/activity-feed";
import { getActivity } from "#/packages/workspace/activity.functions";
import { listWorkspaces } from "#/packages/workspace/workspace.functions";

export const Route = createFileRoute("/_authed/_app/observability")({
    loader: async () => {
        const [calls, { workspaces }] = await Promise.all([getActivity({ data: {} }), listWorkspaces()]);
        return { calls, workspaces: workspaces.map((w) => ({ id: w.id, name: w.name })) };
    },
    component: Observability,
});

function Observability() {
    const { calls, workspaces } = Route.useLoaderData();

    return (
        <div className="space-y-8">
            <header className="space-y-1">
                <h1 className="text-xl font-semibold tracking-tight">Observability</h1>
                <p className="text-sm text-muted-foreground">
                    Every tool call connected apps make, across all projects, as it happens.
                </p>
            </header>
            <ActivityFeed initial={calls} workspaces={workspaces} />
        </div>
    );
}
