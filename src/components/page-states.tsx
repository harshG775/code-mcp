import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";
import { Button } from "#/components/ui/button";

/** Shown while a page loads slowly, so the layout does not jump when the content arrives. */
export function PageSkeleton() {
    return (
        <div className="space-y-4" role="status" aria-label="Loading">
            <div className="h-6 w-40 animate-pulse rounded bg-muted" />
            <div className="h-4 w-72 max-w-full animate-pulse rounded bg-muted" />
            <div className="h-48 animate-pulse rounded-xl bg-muted/60" />
        </div>
    );
}

/** Shown when a page fails to load: says what happened and offers a way forward. */
export function PageError({ error }: ErrorComponentProps) {
    const router = useRouter();
    return (
        <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed px-6 py-10" role="alert">
            <TriangleAlert className="size-6 text-destructive" />
            <div className="space-y-1">
                <p className="font-medium">This page could not load</p>
                <p className="text-sm text-muted-foreground">
                    {error instanceof Error && error.message ? error.message : "Something went wrong."}
                </p>
            </div>
            <Button variant="outline" onClick={() => void router.invalidate()}>
                Try again
            </Button>
        </div>
    );
}
