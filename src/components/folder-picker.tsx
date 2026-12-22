import { ArrowUp, Folder, HardDrive } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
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
        <div className="grid gap-2">
            <Label htmlFor="folder-path">Folder</Label>
            <Input
                id="folder-path"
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
                className="font-mono"
            />

            <div className="max-h-56 overflow-auto rounded-md border text-sm" aria-busy={loading} aria-label="Folders">
                {listing?.parent !== null && listing?.parent !== undefined && (
                    <Button
                        type="button"
                        variant="ghost"
                        className="w-full justify-start rounded-none border-b text-muted-foreground"
                        onClick={() => void load(listing.parent ?? undefined)}
                    >
                        <ArrowUp /> Up one level
                    </Button>
                )}
                {listing?.folders.map((folder) => (
                    <Button
                        key={folder.path}
                        type="button"
                        variant="ghost"
                        className="w-full justify-start rounded-none"
                        onClick={() => void load(folder.path)}
                    >
                        {listing.path === null ? (
                            <HardDrive className="text-muted-foreground" />
                        ) : (
                            <Folder className="text-muted-foreground" />
                        )}
                        {folder.name}
                    </Button>
                ))}
                {listing && listing.folders.length === 0 && (
                    <p className="px-3 py-2 text-muted-foreground">No sub-folders here.</p>
                )}
                {!listing && !error && <p className="px-3 py-2 text-muted-foreground">Loading...</p>}
                {error && <p className="px-3 py-2 text-destructive">{error}</p>}
            </div>
        </div>
    );
}
