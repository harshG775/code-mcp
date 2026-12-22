import { chmodSync, createWriteStream, lstatSync, mkdirSync, type WriteStream } from "node:fs";
import { readdir, realpath, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { isInside, realpathOfExisting } from "./workspace";

const SPILL_TTL_MS = 24 * 60 * 60_000;

export const spillDir = (userId: string) => path.join(os.tmpdir(), "code-mcp-output", userId.replace(/[^\w-]/g, "_"));

async function pruneOld(dir: string) {
    const names = await readdir(dir).catch(() => []);
    await Promise.all(
        names.map(async (name) => {
            const file = path.join(dir, name);
            const info = await stat(file).catch(() => null);
            if (info && Date.now() - info.mtimeMs > SPILL_TTL_MS) await rm(file, { force: true });
        }),
    );
}

export function createSpill(userId: string, id: string): { path: string; stream: WriteStream } {
    const dir = spillDir(userId);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    // The temp directory is shared on some systems: refuse a planted symlink and keep the folder private.
    if (lstatSync(dir).isSymbolicLink()) throw new Error("Output folder is a symlink.");
    chmodSync(dir, 0o700);
    void pruneOld(dir);
    const file = path.join(dir, `${id}.log`);
    return { path: file, stream: createWriteStream(file, { mode: 0o600 }) };
}

export async function resolveSpillFile(userId: string, input: string): Promise<string | null> {
    const dir = await realpath(spillDir(userId)).catch(() => null);
    if (!dir) return null;
    const abs = path.resolve(input);
    return isInside(dir, await realpathOfExisting(abs)) ? abs : null;
}
