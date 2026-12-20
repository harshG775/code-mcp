import { ArrowUp, Folder, HardDrive } from "lucide-react";
import { useEffect, useState } from "react";
import type { BrowseResult } from "#/packages/workspace/browse";
import { browseFolders } from "#/packages/workspace/workspace.functions";

type Props = {
    value: string;
    onChange: (path: string) => void;
};

export function FolderPicker({ value, onChange }: Props) {
    const [listing, setListing] = useState<BrowseResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    async function load(path?: string) {
        setLoading(true);
        setError(null);
        try {
            const result = await browseFolders({ data: { path } });
            setListing(result);
            if (result.path) onChange(result.path);
        } catch {
            setError("Can't open that folder.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void load(value || undefined);
        // Only the first listing is automatic; later ones follow clicks and Enter.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <div className="space-y-2">
            <input
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === "Enter") {
                        e.preventDefault();
                        void load(value || undefined);
                    }
                }}
                placeholder="Folder path, then press Enter"
                spellCheck={false}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />

            <div className="max-h-64 overflow-auto rounded-md border bg-card text-sm">
                {listing?.parent !== null && listing?.parent !== undefined && (
                    <button
                        type="button"
                        onClick={() => void load(listing.parent ?? undefined)}
                        className="flex w-full items-center gap-2 border-b px-3 py-2 text-left text-muted-foreground hover:bg-accent"
                    >
                        <ArrowUp className="size-4" /> Up
                    </button>
                )}
                {listing?.folders.map((folder) => (
                    <button
                        key={folder.path}
                        type="button"
                        onClick={() => void load(folder.path)}
                        className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent"
                    >
                        {listing.path === null ? (
                            <HardDrive className="size-4 text-muted-foreground" />
                        ) : (
                            <Folder className="size-4 text-muted-foreground" />
                        )}
                        {folder.name}
                    </button>
                ))}
                {listing && listing.folders.length === 0 && (
                    <p className="px-3 py-2 text-muted-foreground">No sub-folders.</p>
                )}
                {!listing && !error && <p className="px-3 py-2 text-muted-foreground">Loading...</p>}
                {error && <p className="px-3 py-2 text-destructive">{error}</p>}
            </div>
            {loading && listing && <p className="text-xs text-muted-foreground">Loading...</p>}
        </div>
    );
}
