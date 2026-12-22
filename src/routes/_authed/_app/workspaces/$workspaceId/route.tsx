import { createFileRoute, Link, notFound, Outlet } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "#/components/ui/button";
import { getMcpUrl, getWorkspace } from "#/packages/workspace/workspace.functions";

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
    component: WorkspaceLayout,
});

const tabClass = "rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground";
const activeTab = { className: "bg-muted text-foreground" };

function WorkspaceLayout() {
    const { workspace } = Route.useLoaderData();

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <Button variant="ghost" size="sm" render={<Link to="/workspaces" />}>
                    <ArrowLeft /> All workspaces
                </Button>
                <nav className="flex items-center gap-1" aria-label={`${workspace.name} sections`}>
                    <Link
                        to="/workspaces/$workspaceId"
                        params={{ workspaceId: workspace.id }}
                        activeOptions={{ exact: true }}
                        className={tabClass}
                        activeProps={activeTab}
                    >
                        Overview
                    </Link>
                    <Link
                        to="/workspaces/$workspaceId/activity"
                        params={{ workspaceId: workspace.id }}
                        className={tabClass}
                        activeProps={activeTab}
                    >
                        Observability
                    </Link>
                </nav>
            </div>
            <Outlet />
        </div>
    );
}
