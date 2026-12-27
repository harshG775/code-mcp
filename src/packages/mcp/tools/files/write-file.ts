import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { preview, requirePermission } from "../../lib/permissions";
import { run } from "../../lib/result";
import { takeSnapshot } from "../../lib/snapshots";
import { encodeText, readText, writeAtomic } from "../../lib/text-file";
import {
    assertReadWhole,
    assertUsableName,
    assertWritable,
    markWritten,
    oneAtATime,
    relativeToWorkspace,
    resolveInWorkspace,
} from "../../lib/workspace";

export function registerWriteFile(server: McpServer) {
    server.registerTool(
        "write_file",
        {
            title: "Write File",
            description: `Create a new file, or replace the whole content of an existing one. To change part of a file use edit_file, which is safer and shorter.
Replacing requires the whole file to have been read with read_file first, and fails if the file changed since. Missing parent folders are created. The result gives a snapshot id that restore_file can undo to.
Fails on protected files: git internals, secrets, agent settings, shell start-up files and editor task files.`,
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file, relative to the workspace root"),
                content: z.string().describe("Full file content"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
        },
        ({ file_path, content }, ctx) =>
            run(async () => {
                await requirePermission({
                    edit: `write_file ${file_path}\n${preview(content)}`,
                    signal: ctx.mcpReq.signal,
                });
                return oneAtATime(async () => {
                    const abs = await resolveInWorkspace(file_path);
                    await assertWritable(abs);
                    const exists = await stat(abs).then(
                        () => true,
                        () => false,
                    );
                    if (exists) await assertReadWhole(abs);
                    else await assertUsableName(abs);
                    const data = encodeText(content, exists ? (await readText(abs)).encoding : "utf-8");

                    const snapshot = await takeSnapshot(abs, "write");
                    await mkdir(path.dirname(abs), { recursive: true });
                    await writeAtomic(abs, data);
                    await markWritten(abs);
                    return `${exists ? "Updated" : "Created"} ${await relativeToWorkspace(abs)} (snapshot ${snapshot})`;
                });
            }),
    );
}
