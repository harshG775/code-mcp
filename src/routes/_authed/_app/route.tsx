import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "#/components/app-shell";
import { listWorkspaces } from "#/packages/workspace/workspace.functions";

export const Route = createFileRoute("/_authed/_app")({
    loader: async () => {
        const { workspaces, activeId } = await listWorkspaces();
        return { workspaces: workspaces.map((w) => ({ id: w.id, name: w.name })), activeId };
    },
    component: AppLayout,
});

function AppLayout() {
    const { user } = Route.useRouteContext();
    const { workspaces, activeId } = Route.useLoaderData();
    return (
        <AppShell user={user} workspaces={workspaces} activeId={activeId}>
            <Outlet />
        </AppShell>
    );
}
