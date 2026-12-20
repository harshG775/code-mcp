import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { authClient } from "#/packages/auth/auth-client";
import { needsOwnerSetup } from "#/packages/auth/auth.functions";

export const Route = createFileRoute("/_auth/sign-in")({
    loader: async () => ({ setup: await needsOwnerSetup() }),
    staleTime: 0,
    component: SignIn,
});

function SignIn() {
    const { setup } = Route.useLoaderData();
    const router = useRouter();
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        setPending(true);

        const form = new FormData(e.currentTarget);
        const get = (key: string) => {
            const value = form.get(key);
            return typeof value === "string" ? value : "";
        };
        const email = get("email");
        const password = get("password");

        const { error } = setup
            ? await authClient.signUp.email({ email, password, name: get("name") })
            : await authClient.signIn.email({ email, password });

        setPending(false);
        if (error) return setError(error.message ?? "Something went wrong");

        await router.invalidate();
        await router.navigate({ to: "/" });
    }

    return (
        <main className="grid min-h-screen place-items-center bg-neutral-50 p-4">
            <form
                onSubmit={onSubmit}
                className="w-full max-w-sm space-y-4 rounded-xl border border-neutral-200 bg-white p-6 shadow-sm"
            >
                <div>
                    <h1 className="text-xl font-semibold">{setup ? "Create owner account" : "Sign in"}</h1>
                    <p className="text-sm text-neutral-500">
                        {setup
                            ? "First-time setup. This account becomes the owner and sign-up closes afterwards."
                            : "Welcome back."}
                    </p>
                </div>

                {setup && <Field label="Name" name="name" autoComplete="name" />}
                <Field label="Email" name="email" type="email" autoComplete="email" />
                <Field
                    label="Password"
                    name="password"
                    type="password"
                    autoComplete={setup ? "new-password" : "current-password"}
                    minLength={8}
                />

                {error && <p className="text-sm text-red-600">{error}</p>}

                <button
                    type="submit"
                    disabled={pending}
                    className="w-full rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                    {pending ? "Please wait…" : setup ? "Create account" : "Sign in"}
                </button>
            </form>
        </main>
    );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<"input">) {
    return (
        <label className="block space-y-1 text-sm font-medium">
            {label}
            <input
                required
                {...props}
                className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm font-normal outline-none focus:border-neutral-900"
            />
        </label>
    );
}
