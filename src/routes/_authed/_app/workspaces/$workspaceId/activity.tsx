import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { ActivityFeed } from "#/components/activity-feed";
import { getActivity } from "#/packages/workspace/activity.functions";

const parent = getRouteApi("/_authed/_app/workspaces/$workspaceId");

export const Route = createFileRoute("/_authed/_app/workspaces/$workspaceId/activity")({
    loader: ({ params }) => getActivity({ data: { workspaceId: params.workspaceId } }),
    component: WorkspaceActivity,
});

function WorkspaceActivity() {
    const calls = Route.useLoaderData();
    const { workspace } = parent.useLoaderData();

    return (
        <div className="space-y-6">
            <p className="text-sm text-muted-foreground">
                Tool calls made while "{workspace.name}" was the active workspace.
            </p>
            <ActivityFeed initial={calls} workspaceId={workspace.id} />
        </div>
    );
}
