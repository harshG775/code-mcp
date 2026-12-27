import { chmodSync, createWriteStream, lstatSync, mkdirSync, type WriteStream } from "node:fs";
import { readdir, realpath, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { APP_NAME } from "../../constants";
import { isInside, realpathOfExisting } from "./workspace";

const SPILL_TTL_MS = 24 * 60 * 60_000;
const SPILL_DIR = path.join(os.tmpdir(), `${APP_NAME}-output`);

async function pruneOld() {
    const names = await readdir(SPILL_DIR).catch(() => []);
    await Promise.all(
        names.map(async (name) => {
            const file = path.join(SPILL_DIR, name);
            const info = await stat(file).catch(() => null);
            if (info && Date.now() - info.mtimeMs > SPILL_TTL_MS) await rm(file, { force: true });
        }),
    );
}

/** Saves output too long to return in one reply, so it can be read back with read_file. */
export function createSpill(id: string): { path: string; stream: WriteStream } {
    mkdirSync(SPILL_DIR, { recursive: true, mode: 0o700 });
    // The temp directory is shared on some systems: refuse a planted symlink and keep the folder private.
    if (lstatSync(SPILL_DIR).isSymbolicLink()) throw new Error("Output folder is a symlink.");
    chmodSync(SPILL_DIR, 0o700);
    void pruneOld();
    const file = path.join(SPILL_DIR, `${id}.log`);
    return { path: file, stream: createWriteStream(file, { mode: 0o600 }) };
}

export async function resolveSpillFile(input: string): Promise<string | null> {
    const dir = await realpath(SPILL_DIR).catch(() => null);
    if (!dir) return null;
    const abs = path.resolve(input);
    return isInside(dir, await realpathOfExisting(abs)) ? abs : null;
}
