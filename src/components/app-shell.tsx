import { Link, useRouter } from "@tanstack/react-router";
import { Check, ChevronsUpDown, Folder, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "#/components/ui/avatar";
import { Button } from "#/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu";
import { NotificationBell } from "#/components/notification-bell";
import { signOut } from "#/packages/auth/auth.functions";
import { openWorkspace } from "#/packages/workspace/workspace.functions";

type ShellUser = { name: string; email: string; image?: string | null };
type ShellWorkspace = { id: string; name: string };

const NAV = [
    { to: "/workspaces", label: "Workspaces" },
    { to: "/connections", label: "Claude access" },
    { to: "/observability", label: "Observability" },
] as const;

/** Shows which workspace Claude is working in, and switches it without leaving the page. */
function WorkspaceSwitcher({ workspaces, activeId }: { workspaces: ShellWorkspace[]; activeId: string | null }) {
    const router = useRouter();
    const active = workspaces.find((w) => w.id === activeId);

    async function onSwitch(workspace: ShellWorkspace) {
        if (workspace.id === activeId) return;
        try {
            await openWorkspace({ data: { id: workspace.id } });
            await router.invalidate();
            toast.success(`Claude is now working in ${workspace.name}`);
        } catch {
            toast.error("Could not switch workspace", { description: "Try again in a moment." });
        }
    }

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                render={
                    <Button
                        variant="outline"
                        size="sm"
                        className="max-w-40 sm:max-w-56"
                        aria-label="Switch workspace"
                    />
                }
            >
                <span
                    className={`size-2 shrink-0 rounded-full ${active ? "bg-emerald-500" : "bg-muted-foreground/50"}`}
                />
                <span className="truncate">{active?.name ?? "No workspace open"}</span>
                <ChevronsUpDown className="text-muted-foreground" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuGroup className="max-h-72 overflow-y-auto">
                    <DropdownMenuLabel>Switch workspace</DropdownMenuLabel>
                    {workspaces.length === 0 && (
                        <p className="px-2 py-1.5 text-sm text-muted-foreground">No workspaces yet.</p>
                    )}
                    {workspaces.map((w) => (
                        <DropdownMenuItem key={w.id} onClick={() => void onSwitch(w)}>
                            <span className="min-w-0 flex-1 truncate">{w.name}</span>
                            {w.id === activeId && <Check />}
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem render={<Link to="/workspaces" />}>
                    <Folder /> Manage workspaces
                </DropdownMenuItem>
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export function AppShell({
    user,
    workspaces,
    activeId,
    children,
}: {
    user: ShellUser;
    workspaces: ShellWorkspace[];
    activeId: string | null;
    children: React.ReactNode;
}) {
    const router = useRouter();

    async function onSignOut() {
        await signOut();
        await router.invalidate();
        await router.navigate({ to: "/sign-in" });
    }

    return (
        <div className="flex min-h-svh flex-col bg-background">
            <a
                href="#main"
                className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:shadow-md"
            >
                Skip to content
            </a>
            <header className="border-b">
                <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
                    <Link to="/workspaces" className="hidden font-semibold tracking-tight sm:block">
                        code-mcp
                    </Link>
                    <nav
                        aria-label="Main"
                        className="-mx-1 flex min-w-0 flex-1 items-center gap-1 overflow-x-auto px-1 [scrollbar-width:none]"
                    >
                        {NAV.map((item) => (
                            <Link
                                key={item.to}
                                to={item.to}
                                className="relative shrink-0 rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                                activeProps={{ className: "bg-muted text-foreground" }}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>

                    <WorkspaceSwitcher workspaces={workspaces} activeId={activeId} />
                    <NotificationBell />

                    <DropdownMenu>
                        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account" />}>
                            <Avatar size="sm">
                                <AvatarImage src={user.image ?? undefined} alt="" />
                                <AvatarFallback>{user.name.charAt(0).toUpperCase()}</AvatarFallback>
                            </Avatar>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuGroup>
                                <DropdownMenuLabel className="space-y-0.5">
                                    <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
                                    <p className="truncate text-xs font-normal">{user.email}</p>
                                </DropdownMenuLabel>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={() => void onSignOut()}>
                                <LogOut /> Sign out
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </header>
            <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
                {children}
            </main>
        </div>
    );
}
