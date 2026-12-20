import { createFileRoute, useRouter } from "@tanstack/react-router";
import { signOut } from "#/packages/auth/auth.functions";

export const Route = createFileRoute("/_authed/")({ component: Home });

function Home() {
    const { user, session } = Route.useRouteContext();
    const router = useRouter();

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
