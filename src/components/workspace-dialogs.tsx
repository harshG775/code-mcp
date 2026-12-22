import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "#/components/copy-button";
import { FolderPicker } from "#/components/folder-picker";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "#/components/ui/alert-dialog";
import { Button } from "#/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { createWorkspace, deleteWorkspace, renameWorkspace } from "#/packages/workspace/workspace.functions";

type WorkspaceRef = { id: string; name: string };

function errorMessage(err: unknown) {
    return err instanceof Error ? err.message : "Something went wrong";
}

export function AddWorkspaceDialog({ trigger }: { trigger: React.ReactElement }) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [path, setPath] = useState("");
    const [name, setName] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        setPending(true);
        try {
            await createWorkspace({ data: { path, name: name.trim() || undefined } });
            await router.invalidate();
            toast.success("Workspace added");
            setOpen(false);
            setPath("");
            setName("");
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger render={trigger} />
            <DialogContent className="sm:max-w-lg">
                <form onSubmit={onSubmit} className="grid gap-6">
                    <DialogHeader>
                        <DialogTitle>Add a workspace</DialogTitle>
                        <DialogDescription>
                            Pick a folder on this computer. Claude can only work inside the active workspace.
                        </DialogDescription>
                    </DialogHeader>

                    {open && <FolderPicker value={path} onChange={setPath} />}

                    <div className="grid gap-2">
                        <Label htmlFor="workspace-name">Name</Label>
                        <Input
                            id="workspace-name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Defaults to the folder name"
                            maxLength={80}
                        />
                    </div>

                    {error && <p className="text-sm text-destructive">{error}</p>}

                    <DialogFooter>
                        <Button type="submit" disabled={pending || !path}>
                            {pending ? "Adding..." : "Add workspace"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function RenameWorkspaceDialog({
    workspace,
    open,
    onOpenChange,
}: {
    workspace: WorkspaceRef;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    const router = useRouter();
    const [name, setName] = useState(workspace.name);
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    useEffect(() => {
        if (open) {
            setName(workspace.name);
            setError(null);
        }
    }, [open, workspace.name]);

    async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setError(null);
        setPending(true);
        try {
            await renameWorkspace({ data: { id: workspace.id, name } });
            await router.invalidate();
            toast.success("Workspace renamed");
            onOpenChange(false);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setPending(false);
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent>
                <form onSubmit={onSubmit} className="grid gap-6">
                    <DialogHeader>
                        <DialogTitle>Rename workspace</DialogTitle>
                        <DialogDescription>This only changes the name shown here, not the folder.</DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-2">
                        <Label htmlFor="rename-workspace">Name</Label>
                        <Input
                            id="rename-workspace"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            maxLength={80}
                            autoFocus
                        />
                    </div>
                    {error && <p className="text-sm text-destructive">{error}</p>}
                    <DialogFooter>
                        <Button type="submit" disabled={pending || !name.trim() || name === workspace.name}>
                            Save changes
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function DeleteWorkspaceDialog({
    workspace,
    open,
    onOpenChange,
    onDeleted,
}: {
    workspace: WorkspaceRef;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onDeleted?: () => void | Promise<void>;
}) {
    const router = useRouter();

    async function onConfirm() {
        try {
            await deleteWorkspace({ data: { id: workspace.id } });
        } catch {
            toast.error("Could not delete the workspace", { description: "Try again in a moment." });
            return;
        }
        await router.invalidate();
        toast.success(`Deleted ${workspace.name}`, { description: "The folder itself was not touched." });
        await onDeleted?.();
    }

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete "{workspace.name}"?</AlertDialogTitle>
                    <AlertDialogDescription>
                        The workspace is removed from this list. Your files stay where they are. If it is the active
                        workspace, Claude has nowhere to work until you open another one.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={() => void onConfirm()}>
                        Delete workspace
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}

export function ConnectDialog({
    mcpUrl,
    open,
    onOpenChange,
}: {
    mcpUrl: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}) {
    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Connect Claude</DialogTitle>
                    <DialogDescription>
                        You do this once. Claude then works in whichever workspace is active.
                    </DialogDescription>
                </DialogHeader>
                <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                    <li>In Claude, add a custom connector with this URL.</li>
                    <li>Sign in here and choose what Claude may do.</li>
                    <li>Switch workspaces on this page whenever you like.</li>
                </ol>
                <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-md border bg-muted px-3 py-2 font-mono text-sm">
                        {mcpUrl}
                    </code>
                    <CopyButton value={mcpUrl} label="Copy connector URL" />
                </div>
            </DialogContent>
        </Dialog>
    );
}
