import { lstat, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { configDir, dataDir } from "../../data-dir";
import { isProtectedPath, isSecretPath } from "./protected-paths";

/** The folder every file tool is confined to: the one given to the server, or else the one it was started in. */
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

/** The server's own settings and data, which a workspace such as the home folder contains. */
export async function isServerFile(abs: string): Promise<boolean> {
    const real = await realpathOfExisting(abs);
    const dirs = await Promise.all([configDir(), dataDir()].map(realpathOfExisting));
    return dirs.some((dir) => isInside(dir, real));
}

export async function isSecret(abs: string): Promise<boolean> {
    return (await isServerFile(abs)) || (await bothNames(abs)).some(isSecretPath);
}

export async function assertWritable(abs: string) {
    if (await isServerFile(abs)) {
        throw new Error("Modifying the server's permission settings and data is blocked: only the user can.");
    }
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
            if (isSecretPath(rel) || isSecretPath(toRelative(root, real)) || (await isServerFile(real))) return [];
            const info = await stat(real).catch(() => null);
            return info?.isFile() ? [{ abs, rel, mtimeMs: info.mtimeMs }] : [];
        }),
    );
    return checked.flat();
}

type Seen = {
    mtimeMs: number;
    /** Lines shown so far without a gap, counting from line 1. */
    seenTo: number;
    /** The model knows the whole content, so replacing the file loses nothing it has not seen. */
    whole: boolean;
};
const reads = new Map<string, Seen>();

/** One key for every spelling of a path, as Windows and macOS do not tell upper and lower case apart. */
export const samePathKey = (file: string) =>
    process.platform === "win32" || process.platform === "darwin" ? file.toLowerCase() : file;

/**
 * Windows accepts these but most programs cannot open or delete the result: names ending in a dot or space,
 * and "name:stream", which hides the content inside another file.
 */
export async function assertUsableName(abs: string) {
    if (process.platform !== "win32") return;
    const parts = (await relativeToWorkspace(abs)).split("/");
    const bad = parts.find((part) => part !== "." && (/[. ]$/.test(part) || part.includes(":")));
    if (bad) throw new Error(`Not a usable file name on Windows: ${bad}`);
}

/** Records that lines `from` to `to`, of a file with `total` lines, were shown. */
export async function markRead(abs: string, from: number, to: number, total: number) {
    const { mtimeMs } = await stat(abs);
    const previous = reads.get(samePathKey(abs));
    const same = previous?.mtimeMs === mtimeMs ? previous : undefined;
    let seenTo = same?.seenTo ?? 0;
    if (from <= seenTo + 1) seenTo = Math.max(seenTo, to);
    reads.set(samePathKey(abs), { mtimeMs, seenTo, whole: same?.whole === true || seenTo >= total });
}

/** After the model replaced the whole file. */
export async function markWritten(abs: string) {
    reads.set(samePathKey(abs), { mtimeMs: (await stat(abs)).mtimeMs, seenTo: 0, whole: true });
}

/** After the model changed part of the file. Lines may have moved, so a partial read starts over. */
export async function markEdited(abs: string) {
    const whole = reads.get(samePathKey(abs))?.whole === true;
    reads.set(samePathKey(abs), { mtimeMs: (await stat(abs)).mtimeMs, seenTo: 0, whole });
}

export function moveRead(from: string, to: string) {
    const seen = reads.get(samePathKey(from));
    reads.delete(samePathKey(from));
    reads.delete(samePathKey(to));
    if (seen) reads.set(samePathKey(to), seen);
}

export function forgetRead(abs: string) {
    reads.delete(samePathKey(abs));
}

export async function assertReadFresh(abs: string): Promise<Seen> {
    const seen = reads.get(samePathKey(abs));
    if (seen === undefined) {
        throw new Error("File has not been read yet. Read it with read_file before modifying it.");
    }
    if ((await stat(abs)).mtimeMs !== seen.mtimeMs) {
        throw new Error("File was modified since it was last read. Read it again before modifying it.");
    }
    return seen;
}

export async function assertReadWhole(abs: string) {
    if (!(await assertReadFresh(abs)).whole) {
        throw new Error(
            "Only part of this file has been read, so replacing it would drop content you have not seen. Read the rest with read_file, in order from line 1, or change it with edit_file. A file with lines too long to show can only be changed with edit_file.",
        );
    }
}

let lastChange: Promise<unknown> = Promise.resolve();

/** Runs file changes one at a time: clients send calls in parallel, and two edits of one file would lose one. */
export function oneAtATime<T>(change: () => Promise<T>): Promise<T> {
    const result = lastChange.then(change);
    lastChange = result.catch(() => undefined);
    return result;
}
