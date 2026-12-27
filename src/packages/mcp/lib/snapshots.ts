import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { SNAPSHOT_DIR } from "#/packages/data-dir";
import { relativeToWorkspace } from "./workspace";

const MAX_SNAPSHOTS = 200;
const MAX_SNAPSHOT_BYTES = 50 * 1024 * 1024;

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

const metaFile = (id: string) => path.join(SNAPSHOT_DIR, `${id}.json`);
export const snapshotContent = (id: string) => path.join(SNAPSHOT_DIR, `${id}.bin`);

let sequence = 0;

async function prune() {
    const ids = (await readdir(SNAPSHOT_DIR)).filter((name) => name.endsWith(".json")).sort();
    for (const name of ids.slice(0, -MAX_SNAPSHOTS)) {
        const id = path.basename(name, ".json");
        await rm(snapshotContent(id), { force: true });
        await rm(metaFile(id), { force: true });
    }
}

/** Keeps the file's current content, so the change about to be made can be undone with restore_file. */
export async function takeSnapshot(abs: string, before: Snapshot["before"]): Promise<string> {
    await mkdir(SNAPSHOT_DIR, { recursive: true });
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
    await prune().catch(() => undefined);
    return id;
}

/** Snapshots of one file, newest first. */
export async function snapshotsOf(relativePath: string): Promise<Snapshot[]> {
    const names = (await readdir(SNAPSHOT_DIR).catch(() => [])).filter((name) => name.endsWith(".json"));
    const all = await Promise.all(
        names.map(async (name) => {
            try {
                return snapshotSchema.parse(JSON.parse(await readFile(path.join(SNAPSHOT_DIR, name), "utf8")));
            } catch {
                return null;
            }
        }),
    );
    return all
        .filter((snapshot) => snapshot !== null)
        .filter((snapshot) => snapshot.path === relativePath)
        .sort((a, b) => (a.id < b.id ? 1 : -1));
}
