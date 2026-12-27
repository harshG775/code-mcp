import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { run } from "../../lib/result";
import { resolveSpillFile } from "../../lib/spill";
import { readText } from "../../lib/text-file";
import { isSecret, markRead, resolveInWorkspace } from "../../lib/workspace";

const MAX_LINE_CHARS = 2000;
const DEFAULT_LINE_LIMIT = 2000;
const MAX_OUTPUT_CHARS = 80_000;

/** A workspace file, or else a saved command output (see lib/spill.ts). */
async function resolveReadable(filePath: string): Promise<string> {
    const spilled = await resolveSpillFile(filePath);
    if (spilled) return spilled;
    const abs = await resolveInWorkspace(filePath);
    if (await isSecret(abs)) {
        throw new Error("Reading secret files (.env, .pem, stored credentials, the server's own files) is blocked.");
    }
    return abs;
}

export function registerReadFile(server: McpServer) {
    server.registerTool(
        "read_file",
        {
            title: "Read File",
            description: `Read a text file with line numbers. Required before edit_file. Before write_file on an existing file, the whole file must have been read. Use this instead of cat, head or tail in bash.
Returns up to ${DEFAULT_LINE_LIMIT} lines or ${MAX_OUTPUT_CHARS} characters, then says which offset continues. Lines over ${MAX_LINE_CHARS} characters are cut. For a large file, find the place with grep first and pass offset and limit.
Fails on folders (use list_dir), binary files, files over 10 MB and secrets such as .env.`,
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file, relative to the workspace root"),
                offset: z.number().int().positive().optional().describe("1-based line to start from"),
                limit: z
                    .number()
                    .int()
                    .positive()
                    .optional()
                    .describe(`Max lines to return (default ${DEFAULT_LINE_LIMIT})`),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({ file_path, offset = 1, limit = DEFAULT_LINE_LIMIT }) =>
            run(async () => {
                const abs = await resolveReadable(file_path);
                const { text } = await readText(abs);
                const lines = text.split(/\r?\n/);
                // The empty piece after a final line break is not a line the model needs to see.
                const total = lines.at(-1) === "" ? lines.length - 1 : lines.length;
                if (text === "") {
                    await markRead(abs, 1, 0, total);
                    return "(file is empty)";
                }
                if (offset > lines.length) {
                    await markRead(abs, offset, offset - 1, total);
                    return `(offset ${offset} is past the end of the file, ${lines.length} lines)`;
                }

                const shown: string[] = [];
                let size = 0;
                let firstCut: number | undefined;
                for (const line of lines.slice(offset - 1, offset - 1 + limit)) {
                    const cut = line.length > MAX_LINE_CHARS;
                    const clipped = cut ? `${line.slice(0, MAX_LINE_CHARS)}...` : line;
                    const numbered = `${String(offset + shown.length).padStart(6)}\t${clipped}`;
                    size += numbered.length + 1;
                    if (size > MAX_OUTPUT_CHARS) break;
                    if (cut) firstCut ??= offset + shown.length;
                    shown.push(numbered);
                }

                const end = offset + shown.length - 1;
                // A cut line has not been seen in full, so nothing from it on counts as read.
                await markRead(abs, offset, firstCut === undefined ? end : firstCut - 1, total);
                const body = shown.join("\n");
                return end < lines.length
                    ? `${body}\n\n(showing lines ${offset}-${end} of ${lines.length}; pass offset ${end + 1} to continue)`
                    : body;
            }),
    );
}
