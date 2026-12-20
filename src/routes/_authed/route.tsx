import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getSession } from "#/packages/auth/auth.functions";

// Pathless layout: everything under _authed requires a session.
export const Route = createFileRoute("/_authed")({
    beforeLoad: async () => {
        const session = await getSession();
        if (!session) throw redirect({ to: "/sign-in" });
        return { user: session.user, session: session.session };
    },
    component: Outlet,
});
