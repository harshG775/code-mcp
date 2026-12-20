import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { Button } from "#/components/ui/button";
import { signOut } from "#/packages/auth/auth.functions";
import { getApprovalState, setBashApproval } from "#/packages/workspace/approvals.functions";
import { getCurrentWorkspace } from "#/packages/workspace/workspace.functions";

export const Route = createFileRoute("/_authed/")({
    loader: async () => {
        const [workspace, approval] = await Promise.all([getCurrentWorkspace(), getApprovalState()]);
        return { workspace, approvalRequired: approval.required };
    },
    component: Home,
});

function Home() {
    const { user, session } = Route.useRouteContext();
    const router = useRouter();
    const { workspace: activeWorkspace, approvalRequired } = Route.useLoaderData();

    async function onToggleApproval(required: boolean) {
        await setBashApproval({ data: { required } });
        await router.invalidate();
    }

    async function onSignOut() {
        await signOut();
        await router.invalidate();
        await router.navigate({ to: "/sign-in" });
    }

    return (
        <main className="mx-auto max-w-2xl space-y-6 p-8">
            <header className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold">Home</h1>
                <button
                    onClick={onSignOut}
                    className="rounded-md border bg-background px-3 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
                >
                    Sign out
                </button>
            </header>

            <section className="flex items-center gap-4 rounded-xl border bg-card p-4 text-card-foreground">
                {user.image ? (
                    <img src={user.image} alt="" className="size-12 rounded-full" />
                ) : (
                    <div className="grid size-12 place-items-center rounded-full bg-primary text-lg font-medium text-primary-foreground">
                        {user.name.charAt(0).toUpperCase()}
                    </div>
                )}
                <div>
                    <p className="font-medium">You're signed in as {user.name}</p>
                    <p className="text-sm text-muted-foreground">{user.email}</p>
                </div>
            </section>

            <section className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4 text-card-foreground">
                <div className="min-w-0">
                    <p className="text-sm text-muted-foreground">Active workspace</p>
                    {activeWorkspace ? (
                        <>
                            <p className="font-medium">{activeWorkspace.name}</p>
                            <p className="truncate font-mono text-xs text-muted-foreground">{activeWorkspace.path}</p>
                        </>
                    ) : (
                        <p className="font-medium">None open yet</p>
                    )}
                </div>
                <Button variant="outline" render={<Link to="/workspaces" />}>
                    {activeWorkspace ? "Switch" : "Add one"}
                </Button>
            </section>

            <section className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4 text-card-foreground">
                <div className="min-w-0">
                    <p className="font-medium">Connected apps</p>
                    <p className="text-sm text-muted-foreground">See what each app can do, change it, or revoke it.</p>
                </div>
                <Button variant="outline" render={<Link to="/connections" />}>
                    Manage
                </Button>
            </section>

            <section className="flex items-center justify-between gap-4 rounded-xl border bg-card p-4 text-card-foreground">
                <label htmlFor="approve-bash" className="min-w-0">
                    <p className="font-medium">Approve shell commands</p>
                    <p className="text-sm text-muted-foreground">
                        {approvalRequired
                            ? "Claude waits for your OK before each bash command."
                            : "Claude runs bash commands without asking. Turn this on for untrusted projects."}
                    </p>
                </label>
                <input
                    id="approve-bash"
                    type="checkbox"
                    checked={approvalRequired}
                    onChange={(e) => void onToggleApproval(e.target.checked)}
                    className="size-5 shrink-0 accent-primary"
                />
            </section>

            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-muted-foreground">User ID</dt>
                <dd className="font-mono">{user.id}</dd>
                <dt className="text-muted-foreground">Email verified</dt>
                <dd>{user.emailVerified ? "Yes" : "No"}</dd>
                <dt className="text-muted-foreground">Session expires</dt>
                <dd>{new Date(session.expiresAt).toLocaleString()}</dd>
            </dl>
        </main>
    );
}
