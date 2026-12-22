import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { authClient } from "#/packages/auth/auth-client";
import { needsOwnerSetup } from "#/packages/auth/auth.functions";
import { SETUP_TOKEN_HEADER } from "#/packages/auth/setup-token-header";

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

        const { data, error } = setup
            ? await authClient.signUp.email(
                  { email, password, name: get("name") },
                  { headers: { [SETUP_TOKEN_HEADER]: get("setupCode").trim() } },
              )
            : await authClient.signIn.email({ email, password });

        setPending(false);
        if (error) return setError(error.message ?? "Something went wrong");

        // Mid OAuth flow the server returns the URL to resume authorization at (consent page or client callback).
        if (data && "redirect" in data && data.redirect && "url" in data && typeof data.url === "string") {
            window.location.href = data.url;
            return;
        }

        await router.invalidate();
        await router.navigate({ to: "/" });
    }

    return (
        <main className="grid min-h-screen place-items-center bg-muted p-4">
            <form
                onSubmit={onSubmit}
                className="w-full max-w-sm space-y-4 rounded-xl border border bg-card text-card-foreground p-6 shadow-sm"
            >
                <div>
                    <h1 className="text-xl font-semibold">{setup ? "Create owner account" : "Sign in"}</h1>
                    <p className="text-sm text-muted-foreground">
                        {setup
                            ? "First-time setup. Enter the setup code printed in the server console. This account becomes the owner and sign-up closes afterwards."
                            : "Welcome back."}
                    </p>
                </div>

                {setup && <Field label="Name" name="name" autoComplete="name" />}
                {setup && <Field label="Setup code" name="setupCode" autoComplete="off" />}
                <Field label="Email" name="email" type="email" autoComplete="email" />
                <Field
                    label="Password"
                    name="password"
                    type="password"
                    autoComplete={setup ? "new-password" : "current-password"}
                    minLength={8}
                />

                {error && <p className="text-sm text-destructive">{error}</p>}

                <button
                    type="submit"
                    disabled={pending}
                    className="w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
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
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm font-normal outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
        </label>
    );
}
