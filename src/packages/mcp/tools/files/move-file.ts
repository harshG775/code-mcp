import { lstat, mkdir, rename } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { run } from "../../lib/result";
import {
    assertReadFresh,
    assertWritable,
    forgetRead,
    markRead,
    oneAtATime,
    relativeToWorkspace,
    resolveInWorkspace,
} from "../../lib/workspace";

export function registerMoveFile(server: McpServer) {
    server.registerTool(
        "move_file",
        {
            title: "Move or Rename File",
            description: `Move or rename one file. Missing folders on the way to the new path are created. Never overwrites: it fails if the new path exists. To undo, move the file back.
Does not update imports or other references; find them with grep. Fails on folders, links and protected files.`,
            inputSchema: z.object({
                from: z.string().describe("Current path, relative to the workspace root"),
                to: z.string().describe("New path including the file name, relative to the workspace root"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        },
        ({ from, to }) =>
            run(() =>
                oneAtATime(async () => {
                    const [source, target] = [await resolveInWorkspace(from), await resolveInWorkspace(to)];
                    await assertWritable(source);
                    await assertWritable(target);
                    if (source === target) throw new Error("from and to are the same path.");
                    const info = await lstat(source, { bigint: true });
                    if (!info.isFile()) throw new Error("Not a regular file.");
                    const existing = await lstat(target, { bigint: true }).catch(() => null);
                    // On Windows and macOS, changing only upper/lower case finds the file itself at the new path.
                    if (existing && (existing.ino !== info.ino || existing.dev !== info.dev)) {
                        throw new Error(`${await relativeToWorkspace(target)} already exists.`);
                    }

                    const wasRead = await assertReadFresh(source).then(
                        () => true,
                        () => false,
                    );
                    await mkdir(path.dirname(target), { recursive: true });
                    await rename(source, target);
                    forgetRead(source);
                    if (wasRead) await markRead(target);
                    return `Moved ${await relativeToWorkspace(source)} to ${await relativeToWorkspace(target)}`;
                }),
            ),
    );
}
