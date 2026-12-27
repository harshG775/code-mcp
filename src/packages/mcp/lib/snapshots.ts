import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { snapshotDir } from "#/packages/data-dir";
import { relativeToWorkspace, samePathKey } from "./workspace";

const MAX_SNAPSHOTS = 200;
const MAX_SNAPSHOT_BYTES = 50 * 1024 * 1024;
const MAX_TOTAL_BYTES = 500 * 1024 * 1024;

const snapshotSchema = z.object({
    id: z.string(),
    path: z.string(),
    /** What was about to happen to the file. */
    before: z.enum(["write", "edit", "delete", "restore"]),
    at: z.string(),
    /** False when the file did not exist yet, so restoring removes it. */
    existed: z.boolean(),
});
export type Snapshot = z.infer<typeof snapshotSchema>;

const metaFile = (id: string) => path.join(snapshotDir(), `${id}.json`);
export const snapshotContent = (id: string) => path.join(snapshotDir(), `${id}.bin`);

let sequence = 0;

/** A content file this old without its description was left by a server that stopped halfway. */
const ORPHAN_AGE_MS = 60_000;

/** Keeps the newest snapshots, within both a count and a total size. The newest one is always kept. */
export async function pruneSnapshots(maxCount = MAX_SNAPSHOTS, maxBytes = MAX_TOTAL_BYTES) {
    const names = await readdir(snapshotDir());
    const described = new Set(names.filter((name) => name.endsWith(".json")).map((name) => path.parse(name).name));
    const ids = [...new Set(names.map((name) => path.parse(name).name))].sort().reverse();

    let count = 0;
    let bytes = 0;
    for (const id of ids) {
        if (!described.has(id)) {
            // Ids start with the time they were made.
            if (Date.now() - Number.parseInt(id, 10) < ORPHAN_AGE_MS) continue;
        } else {
            count++;
            bytes += await stat(snapshotContent(id)).then(
                (info) => info.size,
                () => 0,
            );
            if (count === 1 || (count <= maxCount && bytes <= maxBytes)) continue;
        }
        await rm(snapshotContent(id), { force: true });
        await rm(metaFile(id), { force: true });
    }
}

/** Keeps the file's current content, so the change about to be made can be undone with restore_file. */
export async function takeSnapshot(abs: string, before: Snapshot["before"]): Promise<string> {
    await mkdir(snapshotDir(), { recursive: true });
    // Sorts by age as plain text.
    const id = `${Date.now()}-${String(sequence++ % 1000).padStart(3, "0")}`;
    const info = await stat(abs).catch(() => null);
    if (info && info.size > MAX_SNAPSHOT_BYTES) {
        throw new Error(`File is too large to keep an undo copy (${info.size} bytes). Use bash if you are sure.`);
    }
    if (info) await copyFile(abs, snapshotContent(id));
    const snapshot: Snapshot = {
        id,
        path: await relativeToWorkspace(abs),
        before,
        at: new Date().toISOString(),
        existed: info !== null,
    };
    await writeFile(metaFile(id), JSON.stringify(snapshot), { flag: "wx" });
    await pruneSnapshots().catch(() => undefined);
    return id;
}

async function allSnapshots(): Promise<Snapshot[]> {
    const names = (await readdir(snapshotDir()).catch(() => [])).filter((name) => name.endsWith(".json"));
    const all = await Promise.all(
        names.map(async (name) => {
            try {
                return snapshotSchema.parse(JSON.parse(await readFile(path.join(snapshotDir(), name), "utf8")));
            } catch {
                return null;
            }
        }),
    );
    return all.filter((snapshot) => snapshot !== null);
}

/** Snapshots of one file, newest first. */
export async function snapshotsOf(relativePath: string): Promise<Snapshot[]> {
    const wanted = samePathKey(relativePath);
    return (await allSnapshots())
        .filter((snapshot) => samePathKey(snapshot.path) === wanted)
        .sort((a, b) => (a.id < b.id ? 1 : -1));
}

/** A moved file takes its history along. */
export async function moveSnapshots(from: string, to: string) {
    for (const snapshot of await snapshotsOf(from)) {
        await writeFile(metaFile(snapshot.id), JSON.stringify({ ...snapshot, path: to }));
    }
}
