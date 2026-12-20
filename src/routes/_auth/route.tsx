import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getSession } from "#/packages/auth/auth.functions";

export const Route = createFileRoute("/_auth")({
    beforeLoad: async ({ location }) => {
        const session = await getSession();
        // `sig` marks an in-progress OAuth authorization (signed query from the provider).
        // Keep the page so the flow can continue instead of dropping the user on "/".
        const inOAuthFlow = new URLSearchParams(location.searchStr).has("sig");
        if (session && !inOAuthFlow) throw redirect({ to: "/" });
    },
    component: Outlet,
});
