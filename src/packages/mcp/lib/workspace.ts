import { lstat, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { isProtectedPath, isSecretPath } from "./protected-paths";

/** The folder every file tool is confined to: the one the server was started in, next to its `.codemcp/`. */
export const workspaceRoot = () => process.cwd();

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

export async function resolveInWorkspace(input: string): Promise<string> {
    const root = await realpath(workspaceRoot());
    const abs = path.resolve(root, input);
    if (!isInside(root, await realpathOfExisting(abs))) {
        throw new Error(`Path is outside the workspace: ${input}`);
    }
    return abs;
}

const toRelative = (root: string, abs: string) => path.relative(root, abs).split(path.sep).join("/") || ".";

export async function relativeToWorkspace(abs: string): Promise<string> {
    return toRelative(await realpath(workspaceRoot()), abs);
}

/** Both the given path and where it really points, so a link with a harmless name cannot get around a block. */
async function bothNames(abs: string): Promise<string[]> {
    return [await relativeToWorkspace(abs), await relativeToWorkspace(await realpathOfExisting(abs))];
}

export async function isSecret(abs: string): Promise<boolean> {
    return (await bothNames(abs)).some(isSecretPath);
}

export async function assertWritable(abs: string) {
    if ((await bothNames(abs)).some(isProtectedPath)) {
        throw new Error(
            `Modifying ${await relativeToWorkspace(abs)} is blocked: git internals, secrets, server data, agent settings, shell start-up files and editor task files can only be changed by the user.`,
        );
    }
}

/** The files among `files` that search tools may show, with the path to show for each. */
export async function searchableFiles(files: string[]): Promise<{ abs: string; rel: string; mtimeMs: number }[]> {
    const root = await realpath(workspaceRoot());
    const checked = await Promise.all(
        files.map(async (abs) => {
            const real = await realpath(abs).catch(() => null);
            // Symlinks can point outside the workspace, so a file only counts if its real location is inside.
            if (real === null || !isInside(root, real)) return [];
            const rel = toRelative(root, abs);
            if (isSecretPath(rel) || isSecretPath(toRelative(root, real))) return [];
            const info = await stat(real).catch(() => null);
            return info?.isFile() ? [{ abs, rel, mtimeMs: info.mtimeMs }] : [];
        }),
    );
    return checked.flat();
}

const reads = new Map<string, number>();

export async function markRead(abs: string) {
    reads.set(abs, (await stat(abs)).mtimeMs);
}

export function forgetRead(abs: string) {
    reads.delete(abs);
}

export async function assertReadFresh(abs: string) {
    const seen = reads.get(abs);
    if (seen === undefined) {
        throw new Error("File has not been read yet. Read it with read_file before modifying it.");
    }
    if ((await stat(abs)).mtimeMs !== seen) {
        throw new Error("File was modified since it was last read. Read it again before modifying it.");
    }
}

let lastChange: Promise<unknown> = Promise.resolve();

/** Runs file changes one at a time: clients send calls in parallel, and two edits of one file would lose one. */
export function oneAtATime<T>(change: () => Promise<T>): Promise<T> {
    const result = lastChange.then(change);
    lastChange = result.catch(() => undefined);
    return result;
}
