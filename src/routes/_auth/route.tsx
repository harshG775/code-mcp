import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { getSession } from "#/packages/auth/auth.functions";

export const Route = createFileRoute("/_auth")({
    beforeLoad: async () => {
        const session = await getSession();
        if (session) throw redirect({ to: "/" });
    },
    component: Outlet,
});
