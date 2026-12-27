import { TanStackDevtools } from "@tanstack/react-devtools";
import { createRootRoute, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import TanStackQueryDevtools from "#/integrations/tanstack-query/devtools";

export const Route = createRootRoute({ component: Root });

function Root() {
    return (
        <>
            <Outlet />
            <TanStackDevtools
                config={{ position: "bottom-right" }}
                plugins={[{ name: "Tanstack Router", render: <TanStackRouterDevtoolsPanel /> }, TanStackQueryDevtools]}
            />
        </>
    );
}
