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
                    className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100"
                >
                    Sign out
                </button>
            </header>

            <section className="flex items-center gap-4 rounded-xl border border-neutral-200 p-4">
                {user.image ? (
                    <img src={user.image} alt="" className="size-12 rounded-full" />
                ) : (
                    <div className="grid size-12 place-items-center rounded-full bg-neutral-900 text-lg font-medium text-white">
                        {user.name.charAt(0).toUpperCase()}
                    </div>
                )}
                <div>
                    <p className="font-medium">You're signed in as {user.name}</p>
                    <p className="text-sm text-neutral-500">{user.email}</p>
                </div>
            </section>

            <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-neutral-500">User ID</dt>
                <dd className="font-mono">{user.id}</dd>
                <dt className="text-neutral-500">Email verified</dt>
                <dd>{user.emailVerified ? "Yes" : "No"}</dd>
                <dt className="text-neutral-500">Session expires</dt>
                <dd>{new Date(session.expiresAt).toLocaleString()}</dd>
            </dl>
        </main>
    );
}
