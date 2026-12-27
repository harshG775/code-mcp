import { stat } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { listFolder } from "../../lib/list-folder";
import { run } from "../../lib/result";
import { isSecret, resolveInWorkspace } from "../../lib/workspace";

const MAX_ENTRIES = 500;

export function registerListDir(server: McpServer) {
    server.registerTool(
        "list_dir",
        {
            title: "List Folder",
            description: `List what is directly inside one folder, folders first, with file sizes. Use this instead of ls in bash. Includes hidden and git-ignored entries, up to ${MAX_ENTRIES}.
To find files by name anywhere below a folder use glob.`,
            inputSchema: z.object({
                path: z.string().optional().describe("Folder, relative to the workspace root (default: the root)"),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({ path: dir = "." }) =>
            run(async () => {
                const abs = await resolveInWorkspace(dir);
                if (await isSecret(abs)) throw new Error("Listing the server's own data folder is blocked.");
                if (!(await stat(abs)).isDirectory()) throw new Error("Not a folder. Use read_file for files.");
                return listFolder(abs, MAX_ENTRIES);
            }),
    );
}
