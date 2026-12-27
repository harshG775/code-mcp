import { lstat, rm } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { requirePermission } from "../../lib/permissions";
import { run } from "../../lib/result";
import { takeSnapshot } from "../../lib/snapshots";
import { assertWritable, forgetRead, oneAtATime, relativeToWorkspace, resolveInWorkspace } from "../../lib/workspace";

export function registerDeleteFile(server: McpServer) {
    server.registerTool(
        "delete_file",
        {
            title: "Delete File",
            description: `Delete one file. Prefer this over rm in bash, because restore_file can bring the file back.
Fails on folders, links, protected files and files over 50 MB, which are too large to keep an undo copy of.`,
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file, relative to the workspace root"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
        },
        ({ file_path }, ctx) =>
            run(async () => {
                await requirePermission({ edit: `delete_file ${file_path}`, signal: ctx.mcpReq.signal });
                return oneAtATime(async () => {
                    const abs = await resolveInWorkspace(file_path);
                    await assertWritable(abs);
                    if (!(await lstat(abs)).isFile()) throw new Error("Not a regular file.");
                    const snapshot = await takeSnapshot(abs, "delete");
                    await rm(abs);
                    forgetRead(abs);
                    return `Deleted ${await relativeToWorkspace(abs)} (snapshot ${snapshot})`;
                });
            }),
    );
}
