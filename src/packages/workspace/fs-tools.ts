import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { isProtectedPath, isSecretFile } from "./protected-paths";
import { run } from "./result";
import { resolveSpillFile } from "./spill";
import { assertReadFresh, markRead, relativeToWorkspace, resolveInWorkspace, type WorkspaceContext } from "./workspace";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_LINE_CHARS = 2000;
const DEFAULT_LINE_LIMIT = 2000;

async function readText(abs: string): Promise<{ text: string; mtimeMs: number }> {
    const info = await stat(abs);
    if (!info.isFile()) throw new Error("Not a file.");
    if (info.size > MAX_FILE_BYTES) throw new Error(`File is too large (${info.size} bytes).`);
    const buffer = await readFile(abs);
    if (buffer.subarray(0, 8000).includes(0)) throw new Error("File appears to be binary.");
    return { text: buffer.toString("utf8"), mtimeMs: info.mtimeMs };
}

async function recordWrite(userId: string, abs: string) {
    markRead(userId, abs, (await stat(abs)).mtimeMs);
}

async function assertWritable(root: string, abs: string) {
    const rel = await relativeToWorkspace(root, abs);
    if (isProtectedPath(rel)) {
        throw new Error(
            `Modifying ${rel} is blocked: git internals, secrets, shell start-up files and editor task files can only be changed by the user.`,
        );
    }
}

export function registerReadTool(server: McpServer, { userId, getRoot }: WorkspaceContext) {
    server.registerTool(
        "read_file",
        {
            title: "Read File",
            description:
                "Read a text file with line numbers. Paths are relative to the workspace root. Use offset and limit for large files.",
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file to read"),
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
                const root = await getRoot();
                // Besides the workspace, allow this user's own saved command output (see spill.ts).
                const abs = await resolveInWorkspace(root, file_path).catch(async (error: unknown) => {
                    const spilled = await resolveSpillFile(userId, file_path);
                    if (spilled) return spilled;
                    throw error;
                });
                if (isSecretFile(path.basename(abs))) throw new Error("Reading .env files is blocked.");
                const { text, mtimeMs } = await readText(abs);
                markRead(userId, abs, mtimeMs);
                if (text === "") return "(file is empty)";

                const lines = text.split(/\r?\n/);
                const slice = lines.slice(offset - 1, offset - 1 + limit);
                if (slice.length === 0) return `(offset ${offset} is past the end of the file, ${lines.length} lines)`;

                const body = slice
                    .map((line, i) => {
                        const clipped = line.length > MAX_LINE_CHARS ? `${line.slice(0, MAX_LINE_CHARS)}...` : line;
                        return `${String(offset + i).padStart(6)}\t${clipped}`;
                    })
                    .join("\n");
                const end = offset + slice.length - 1;
                return end < lines.length
                    ? `${body}\n\n(showing lines ${offset}-${end} of ${lines.length}; pass offset ${end + 1} to continue)`
                    : body;
            }),
    );
}

export function registerWriteTools(server: McpServer, { userId, getRoot }: WorkspaceContext) {
    server.registerTool(
        "write_file",
        {
            title: "Write File",
            description:
                "Create a new file or overwrite an existing one. Overwriting requires the file to have been read with read_file first. Parent directories are created.",
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file to write"),
                content: z.string().describe("Full file content"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
        },
        ({ file_path, content }) =>
            run(async () => {
                const root = await getRoot();
                const abs = await resolveInWorkspace(root, file_path);
                await assertWritable(root, abs);
                const exists = await stat(abs).then(
                    () => true,
                    () => false,
                );
                if (exists) await assertReadFresh(userId, abs);
                await mkdir(path.dirname(abs), { recursive: true });
                await writeFile(abs, content, "utf8");
                await recordWrite(userId, abs);
                return `${exists ? "Updated" : "Created"} ${await relativeToWorkspace(root, abs)}`;
            }),
    );

    server.registerTool(
        "edit_file",
        {
            title: "Edit File",
            description:
                "Replace an exact string in a file. Fails if old_string is not found, or is not unique unless replace_all is set. The file must have been read with read_file first.",
            inputSchema: z.object({
                file_path: z.string().describe("Path of the file to edit"),
                old_string: z.string().min(1).describe("Exact text to replace"),
                new_string: z.string().describe("Replacement text"),
                replace_all: z.boolean().optional().describe("Replace every occurrence"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
        },
        ({ file_path, old_string, new_string, replace_all = false }) =>
            run(async () => {
                const root = await getRoot();
                if (old_string === new_string) throw new Error("old_string and new_string are identical.");
                const abs = await resolveInWorkspace(root, file_path);
                await assertWritable(root, abs);
                await assertReadFresh(userId, abs);
                const { text } = await readText(abs);

                // Match the file's line endings so multi-line edits work on CRLF files.
                const crlf = text.includes("\r\n");
                const fit = (s: string) => (crlf ? s.replace(/\r?\n/g, "\r\n") : s);
                const find = fit(old_string);
                const replacement = fit(new_string);

                const count = text.split(find).length - 1;
                if (count === 0) throw new Error("old_string was not found in the file.");
                if (count > 1 && !replace_all) {
                    throw new Error(
                        `old_string matches ${count} places. Add more surrounding context to make it unique, or set replace_all.`,
                    );
                }

                await writeFile(abs, text.split(find).join(replacement), "utf8");
                await recordWrite(userId, abs);
                const replaced = replace_all ? count : 1;
                return `Edited ${await relativeToWorkspace(root, abs)} (${replaced} replacement${replaced === 1 ? "" : "s"})`;
            }),
    );
}
