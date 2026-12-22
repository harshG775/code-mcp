import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { BashApprovals } from "#/components/bash-approvals";
import { getSession } from "#/packages/auth/auth.functions";

export const Route = createFileRoute("/_authed")({
    beforeLoad: async () => {
        const session = await getSession();
        if (!session) throw redirect({ to: "/sign-in" });
        return { user: session.user, session: session.session };
    },
    component: () => (
        <>
            <Outlet />
            <BashApprovals />
        </>
    ),
});
