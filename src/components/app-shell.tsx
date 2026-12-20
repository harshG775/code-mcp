import { Link, useRouter } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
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
import { signOut } from "#/packages/auth/auth.functions";

type ShellUser = { name: string; email: string; image?: string | null };

const NAV = [
    { to: "/workspaces", label: "Workspaces" },
    { to: "/connections", label: "Claude access" },
    { to: "/observability", label: "Observability" },
] as const;

export function AppShell({ user, children }: { user: ShellUser; children: React.ReactNode }) {
    const router = useRouter();

    async function onSignOut() {
        await signOut();
        await router.invalidate();
        await router.navigate({ to: "/sign-in" });
    }

    return (
        <div className="flex min-h-svh flex-col bg-background">
            <header className="border-b">
                <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-6 px-6">
                    <Link to="/workspaces" className="font-semibold tracking-tight">
                        code-mcp
                    </Link>
                    <nav className="flex flex-1 items-center gap-1">
                        {NAV.map((item) => (
                            <Link
                                key={item.to}
                                to={item.to}
                                className="rounded-md px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
                                activeProps={{ className: "bg-muted text-foreground" }}
                            >
                                {item.label}
                            </Link>
                        ))}
                    </nav>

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
            <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">{children}</main>
        </div>
    );
}
