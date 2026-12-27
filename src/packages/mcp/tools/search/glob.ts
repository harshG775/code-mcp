import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { listFiles } from "../../lib/list-files";
import { run } from "../../lib/result";
import { resolveInWorkspace, searchableFiles } from "../../lib/workspace";

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 1000;

export function registerGlob(server: McpServer) {
    server.registerTool(
        "glob",
        {
            title: "Find Files",
            description: `Find files by name pattern, e.g. "src/**/*.ts" or "**/*.{yml,yaml}". Use this instead of find or ls in bash. To search inside files use grep.
Returns paths sorted by modification time, newest first: ${DEFAULT_LIMIT} by default, up to ${MAX_LIMIT} with limit, and offset for the next page.
Hidden files are included. node_modules, .git and git-ignored files are skipped, unless path points inside an ignored folder, e.g. path "node_modules/zod".`,
            inputSchema: z.object({
                pattern: z
                    .string()
                    .min(1)
                    .describe('Matched against the path from the search folder, so use "**/" to match at any depth'),
                path: z.string().optional().describe("Folder to search in (default: workspace root)"),
                limit: z.number().int().positive().max(MAX_LIMIT).optional(),
                offset: z.number().int().min(0).optional().describe("Results to skip"),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({ pattern, path: dir = ".", limit = DEFAULT_LIMIT, offset = 0 }) =>
            run(async () => {
                const files = await searchableFiles(await listFiles(await resolveInWorkspace(dir), pattern));
                if (files.length === 0) return "No files matched.";
                if (offset >= files.length) return `(offset ${offset} is past the end, ${files.length} files matched)`;

                files.sort((a, b) => b.mtimeMs - a.mtimeMs || (a.rel < b.rel ? -1 : 1));
                const end = Math.min(offset + limit, files.length);
                const shown = files
                    .slice(offset, end)
                    .map((file) => file.rel)
                    .join("\n");
                return end < files.length
                    ? `${shown}\n\n(showing ${offset + 1}-${end} of ${files.length}; pass offset ${end} for more, or narrow the pattern)`
                    : shown;
            }),
    );
}
