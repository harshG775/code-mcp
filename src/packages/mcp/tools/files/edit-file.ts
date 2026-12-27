import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { preview, requirePermission } from "../../lib/permissions";
import { run } from "../../lib/result";
import { takeSnapshot } from "../../lib/snapshots";
import { encodeText, readText, writeAtomic } from "../../lib/text-file";
import {
    assertReadFresh,
    assertWritable,
    markEdited,
    oneAtATime,
    relativeToWorkspace,
    resolveInWorkspace,
} from "../../lib/workspace";

export function registerEditFile(server: McpServer) {
    server.registerTool(
        "edit_file",
        {
            title: "Edit File",
            description: `Replace an exact piece of text in a file. Prefer this over write_file, and over sed in bash, for changing existing files.
Requires read_file first, and fails if the file changed since. old_string must match exactly, including indentation, without the line numbers read_file adds. It must occur once: add surrounding lines to make it unique, or set replace_all to change every occurrence. The result gives a snapshot id that restore_file can undo to.`,
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file, relative to the workspace root"),
                old_string: z.string().min(1).describe("Exact text to replace"),
                new_string: z.string().describe("Replacement text"),
                replace_all: z.boolean().optional().describe("Replace every occurrence"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
        },
        ({ file_path, old_string, new_string, replace_all = false }, ctx) =>
            run(async () => {
                await requirePermission({
                    edit: `edit_file ${file_path}${replace_all ? " (every occurrence)" : ""}\n--- replace\n${preview(old_string)}\n+++ with\n${preview(new_string)}`,
                    signal: ctx.mcpReq.signal,
                });
                return oneAtATime(async () => {
                    if (old_string === new_string) throw new Error("old_string and new_string are identical.");
                    const abs = await resolveInWorkspace(file_path);
                    await assertWritable(abs);
                    await assertReadFresh(abs);
                    const { text, encoding } = await readText(abs);

                    // Match the file's line endings so multi-line edits work on CRLF files.
                    const crlf = text.includes("\r\n");
                    const fit = (s: string) => (crlf ? s.replace(/\r?\n/g, "\r\n") : s);
                    const parts = text.split(fit(old_string));

                    const count = parts.length - 1;
                    if (count === 0) {
                        throw new Error(
                            "old_string was not found in the file. Check indentation, and leave out the line numbers read_file adds.",
                        );
                    }
                    if (count > 1 && !replace_all) {
                        throw new Error(
                            `old_string matches ${count} places. Add more surrounding context to make it unique, or set replace_all.`,
                        );
                    }

                    const data = encodeText(parts.join(fit(new_string)), encoding);
                    const snapshot = await takeSnapshot(abs, "edit");
                    await writeAtomic(abs, data);
                    await markEdited(abs);
                    return `Edited ${await relativeToWorkspace(abs)} (${count} replacement${count === 1 ? "" : "s"}, snapshot ${snapshot})`;
                });
            }),
    );
}
