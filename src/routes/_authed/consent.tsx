import { Brain, Check, LayoutGrid, LockKeyhole } from "lucide-react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Button } from "#/components/ui/button";
import { Label } from "#/components/ui/label";
import { RadioGroup, RadioGroupItem } from "#/components/ui/radio-group";
import { env } from "#/env";
import { authClient } from "#/packages/auth/auth-client";
import { describeScope, getKnownClient } from "#/packages/oauth/known-clients";
import { getOAuthClientInfo, getSession } from "#/packages/auth/auth.functions";
import { saveGrant } from "#/packages/workspace/grants.functions";
import { LEVEL_OPTIONS, type GrantLevel } from "#/packages/workspace/grant-options";

const APP_NAME = env.VITE_APP_TITLE;

type ConsentSearch = {
    client_id: string;
    scope: string;
    claims?: string;
    redirect_uri?: string;
};

export const Route = createFileRoute("/_authed/consent")({
    validateSearch: (search: Record<string, unknown>): ConsentSearch => ({
        client_id: typeof search.client_id === "string" ? search.client_id : "",
        scope: typeof search.scope === "string" ? search.scope : "",
        claims: typeof search.claims === "string" ? search.claims : undefined,
        redirect_uri: typeof search.redirect_uri === "string" ? search.redirect_uri : undefined,
    }),
    loaderDeps: ({ search }) => ({ clientId: search.client_id }),
    loader: async ({ location, deps }) => {
        const [session, client] = await Promise.all([getSession(), getOAuthClientInfo({ data: deps })]);
        if (!session?.user) {
            throw redirect({ to: "/sign-in", search: { redirectTo: location.href } });
        }
        return { user: session.user, client };
    },
    component: RouteComponent,
});

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/);
    const initials = parts.length > 1 ? `${parts[0][0]}${parts[parts.length - 1][0]}` : parts[0]?.slice(0, 2);
    return (initials ?? "").toUpperCase();
}

function RouteComponent() {
    const { client_id, scope, claims, redirect_uri } = Route.useSearch();
    const { user, client } = Route.useLoaderData();

    const [error, setError] = useState<string | null>(null);
    const [isPending, setIsPending] = useState<"allow" | "deny" | null>(null);
    const [level, setLevel] = useState<GrantLevel>("full");

    const clientName = client?.client_name ?? client_id;
    const known = getKnownClient(clientName, client_id);
    const scopes = scope.split(" ").filter(Boolean);
    const requestedClaims = claims ? (JSON.parse(claims) as { userinfo?: Record<string, unknown> }) : undefined;
    const claimNames = requestedClaims?.userinfo ? Object.keys(requestedClaims.userinfo) : [];
    const permissionCount = scopes.length + claimNames.length;

    let redirectHost: string | null = null;
    try {
        redirectHost = redirect_uri ? new URL(redirect_uri).host : null;
    } catch {
        redirectHost = null;
    }

    async function respond(accept: boolean) {
        setError(null);
        setIsPending(accept ? "allow" : "deny");

        if (accept) {
            try {
                await saveGrant({ data: { clientId: client_id, level } });
            } catch {
                setIsPending(null);
                setError("Could not save the access level. Try again.");
                return;
            }
        }

        const { data, error: consentError } = await authClient.oauth2.consent({
            accept,
            claims: requestedClaims,
        });

        if (consentError || !data?.url) {
            setIsPending(null);
            setError(consentError?.message ?? "Something went wrong");
            return;
        }

        window.location.href = data.url;
    }

    return (
        <div className="flex min-h-svh flex-col items-center justify-center gap-6 p-4">
            <div className="flex flex-col items-center gap-5">
                <div className="flex items-center gap-3">
                    <Avatar size="lg" className="size-14 bg-muted">
                        <AvatarImage src={client?.logo_uri ?? known?.logo ?? undefined} alt="" />
                        <AvatarFallback className="bg-transparent">
                            <LayoutGrid className="size-6 text-muted-foreground" />
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex items-center gap-1.5">
                        <span className="h-px w-5 border-t border-dashed border-border" />
                        <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                            <Check className="size-3" />
                        </span>
                        <span className="h-px w-5 border-t border-dashed border-border" />
                    </div>
                    <Avatar size="lg" className="size-14 bg-primary/10">
                        <AvatarFallback className="bg-transparent text-primary">
                            <Brain className="size-6" />
                        </AvatarFallback>
                    </Avatar>
                </div>

                <div className="flex flex-col items-center gap-1.5">
                    <h1 className="text-center font-heading text-xl font-medium text-balance">
                        {clientName} wants to access your account
                    </h1>
                    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <LockKeyhole className="size-3.5 shrink-0" />
                        {known ? (
                            <span>{known.description}</span>
                        ) : (
                            <span>This application is not verified by {APP_NAME}</span>
                        )}
                    </div>
                </div>
            </div>

            <div className="grid w-full max-w-2xl overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-lg sm:grid-cols-[1fr_15rem]">
                <div className="flex flex-col gap-3 p-6">
                    <div className="flex items-center justify-between">
                        <p className="text-sm font-medium">Permissions this app will be granted</p>
                        <span className="shrink-0 text-xs text-muted-foreground">{permissionCount} total</span>
                    </div>
                    <div className="space-y-2">
                        <Label id="level-label" className="text-sm font-medium">
                            What may {clientName} do in your workspace?
                        </Label>
                        <RadioGroup
                            aria-labelledby="level-label"
                            value={level}
                            onValueChange={(value) => setLevel(value as GrantLevel)}
                        >
                            {LEVEL_OPTIONS.map((option) => (
                                <Label
                                    key={option.level}
                                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 font-normal has-data-checked:border-primary has-data-checked:bg-primary/5"
                                >
                                    <RadioGroupItem value={option.level} className="mt-0.5" />
                                    <span className="grid gap-0.5">
                                        <span className="font-medium">{option.title}</span>
                                        <span className="text-muted-foreground">{option.description}</span>
                                    </span>
                                </Label>
                            ))}
                        </RadioGroup>
                    </div>
                    <ul className="flex flex-col gap-2.5">
                        {scopes.map((s) => (
                            <li key={s} className="flex items-start gap-2 text-sm text-muted-foreground">
                                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                                <span>{describeScope(s)}</span>
                            </li>
                        ))}
                        {claimNames.map((c) => (
                            <li key={c} className="flex items-start gap-2 text-sm text-muted-foreground">
                                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                                <span>Share your {c.replace(/_/g, " ")}</span>
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="flex flex-col gap-4 border-t border-border bg-muted/30 p-6 sm:border-t-0 sm:border-l">
                    <div className="flex items-center gap-2.5 rounded-xl border border-border bg-card p-2.5">
                        <Avatar size="sm">
                            <AvatarImage src={user?.image ?? undefined} alt="" />
                            <AvatarFallback>{getInitials(user?.name ?? user?.email ?? "?")}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">{user?.name}</p>
                            <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                        </div>
                    </div>

                    {error && <p className="text-sm text-destructive">{error}</p>}

                    <div className="flex flex-col gap-2">
                        <Button
                            type="button"
                            className="w-full"
                            disabled={isPending !== null}
                            onClick={() => respond(true)}
                        >
                            {isPending === "allow" ? "Please wait..." : "Authorize"}
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            disabled={isPending !== null}
                            onClick={() => respond(false)}
                        >
                            {isPending === "deny" ? "Please wait..." : "Cancel"}
                        </Button>
                    </div>

                    <p className="text-center text-xs text-muted-foreground">
                        Only authorize access if you trust {clientName}.
                        {redirectHost && (
                            <>
                                {" "}
                                You'll be redirected to{" "}
                                <span className="font-medium text-foreground">{redirectHost}</span>.
                            </>
                        )}
                    </p>
                </div>
            </div>
        </div>
    );
}
