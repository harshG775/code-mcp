import { lstat, realpath, stat } from "node:fs/promises";
import path from "node:path";

export type WorkspaceContext = {
    userId: string;
    /**
     * Absolute path of the workspace folder every tool is confined to. Resolved on every tool call,
     * so switching the active workspace in the UI takes effect without reconnecting.
     */
    getRoot: () => Promise<string>;
    /** Aborted when the HTTP request carrying the tool call is dropped by the client. */
    signal?: AbortSignal;
};

export function isInside(root: string, target: string): boolean {
    const rel = path.relative(root, target);
    return rel === "" || (rel !== ".." && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

/** Resolves symlinks on the deepest ancestor that exists, so not-yet-created paths can be checked too. */
export async function realpathOfExisting(target: string): Promise<string> {
    const missing: string[] = [];
    let current = target;
    for (;;) {
        try {
            return path.join(await realpath(current), ...missing.reverse());
        } catch {
            // Exists but cannot be resolved: a broken symlink, whose target could be anywhere.
            if (await lstat(current).catch(() => null))
                throw new Error(`Refusing to follow a broken symlink: ${current}`);
            const parent = path.dirname(current);
            if (parent === current) return target;
            missing.push(path.basename(current));
            current = parent;
        }
    }
}

export async function resolveInWorkspace(rootPath: string, input: string): Promise<string> {
    const root = await realpath(rootPath);
    const abs = path.resolve(root, input);
    if (!isInside(root, await realpathOfExisting(abs))) {
        throw new Error(`Path is outside the workspace: ${input}`);
    }
    return abs;
}

export async function relativeToWorkspace(rootPath: string, abs: string): Promise<string> {
    return (
        path
            .relative(await realpath(rootPath), abs)
            .split(path.sep)
            .join("/") || "."
    );
}

const reads = new Map<string, number>();
const readKey = (userId: string, abs: string) => `${userId}\0${abs}`;

export function markRead(userId: string, abs: string, mtimeMs: number) {
    reads.set(readKey(userId, abs), mtimeMs);
}

export async function assertReadFresh(userId: string, abs: string) {
    const seen = reads.get(readKey(userId, abs));
    if (seen === undefined) {
        throw new Error("File has not been read yet. Read it with read_file before modifying it.");
    }
    if ((await stat(abs)).mtimeMs !== seen) {
        throw new Error("File was modified since it was last read. Read it again before modifying it.");
    }
}
