import { mkdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { requirePermission } from "../../lib/permissions";
import { run } from "../../lib/result";
import { snapshotContent, snapshotsOf, takeSnapshot } from "../../lib/snapshots";
import { writeAtomic } from "../../lib/text-file";
import { assertWritable, forgetRead, oneAtATime, relativeToWorkspace, resolveInWorkspace } from "../../lib/workspace";

export function registerRestoreFile(server: McpServer) {
    server.registerTool(
        "restore_file",
        {
            title: "Restore File",
            description: `Undo a change made by write_file, edit_file or delete_file, by putting a file back as it was before that change. Files changed through bash have no snapshots; use git for those.
Pass the snapshot id from the change you want to undo, or leave it out for the latest change to the file. Undoing the creation of a file deletes it. The current content is kept as a new snapshot first, so a restore can be undone too. The result lists the file's other snapshots.
History follows a file moved with move_file. The newest 200 changes are kept, up to 500 MB in total.`,
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file, relative to the workspace root"),
                snapshot: z.string().optional().describe("Snapshot id (default: the latest for this file)"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
        },
        ({ file_path, snapshot: wanted }, ctx) =>
            run(async () => {
                await requirePermission({ edit: `restore_file ${file_path}`, signal: ctx.mcpReq.signal });
                return oneAtATime(async () => {
                    const abs = await resolveInWorkspace(file_path);
                    await assertWritable(abs);
                    const rel = await relativeToWorkspace(abs);
                    const snapshots = await snapshotsOf(rel);
                    if (snapshots.length === 0) throw new Error(`No snapshots of ${rel}.`);
                    const list = snapshots.map((s) => `${s.id}  before ${s.before} at ${s.at}`).join("\n");
                    const chosen = wanted ? snapshots.find((s) => s.id === wanted) : snapshots[0];
                    if (!chosen) throw new Error(`No snapshot ${wanted} of ${rel}. Available:\n${list}`);

                    // Read before taking the new snapshot, which may push the oldest one out.
                    const saved = snapshotContent(chosen.id);
                    const content = chosen.existed ? await readFile(saved) : null;
                    const mode = chosen.existed ? (await stat(saved)).mode : undefined;
                    const undo = await takeSnapshot(abs, "restore");
                    if (content) {
                        await mkdir(path.dirname(abs), { recursive: true });
                        await writeAtomic(abs, content, mode);
                    } else {
                        await rm(abs, { force: true });
                    }
                    forgetRead(abs);
                    const done = content ? `Restored ${rel}` : `Removed ${rel}, which did not exist`;
                    return `${done} as of before the ${chosen.before} at ${chosen.at}. To undo this, restore snapshot ${undo}.\n\nSnapshots, newest first:\n${list}`;
                });
            }),
    );
}
