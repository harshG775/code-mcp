import { stat } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { grepFiles } from "../../lib/grep-matcher";
import { listFiles } from "../../lib/list-files";
import { run } from "../../lib/result";
import { resolveInWorkspace, searchableFiles } from "../../lib/workspace";

const DEFAULT_LIMIT = 250;
const MAX_OUTPUT_CHARS = 40_000;

const FILE_TYPES = {
    c: ["c", "h"],
    cpp: ["cpp", "cc", "cxx", "hpp", "hh", "h"],
    cs: ["cs"],
    css: ["css", "scss", "sass", "less"],
    go: ["go"],
    html: ["html", "htm"],
    java: ["java"],
    js: ["js", "jsx", "mjs", "cjs"],
    json: ["json", "jsonc"],
    kotlin: ["kt", "kts"],
    md: ["md", "mdx"],
    php: ["php"],
    py: ["py", "pyi"],
    ruby: ["rb"],
    rust: ["rs"],
    sh: ["sh", "bash", "zsh"],
    sql: ["sql"],
    swift: ["swift"],
    toml: ["toml"],
    ts: ["ts", "tsx", "mts", "cts"],
    yaml: ["yaml", "yml"],
};
type FileType = keyof typeof FILE_TYPES;

/** A glob without a slash matches file names at any depth, like ripgrep's --glob. */
const anyDepth = (glob: string) => (glob.includes("/") ? glob : `**/${glob}`);

const hasType = (file: string, type: FileType) =>
    FILE_TYPES[type].some((ext) => file.toLowerCase().endsWith(`.${ext}`));

export function registerGrep(server: McpServer) {
    server.registerTool(
        "grep",
        {
            title: "Search File Contents",
            description: `Search file contents with a JavaScript regular expression. Use this instead of grep or rg in bash. Escape special characters to search for them literally, e.g. "foo\\(".
Returns only file paths by default; set output_mode to "content" for matching lines with line numbers. Returns ${DEFAULT_LIMIT} output lines by default; use offset for the next page.
Hidden files are included. node_modules, .git, git-ignored files, binary files, secrets and files over 10 MB are skipped, unless path points inside an ignored folder. A search stops after 20 seconds and returns what it found so far.`,
            inputSchema: z.object({
                pattern: z.string().min(1).describe("Regular expression to search for"),
                path: z.string().optional().describe("File or folder to search (default: workspace root)"),
                glob: z
                    .string()
                    .optional()
                    .describe(
                        'Only search files matching this glob. Without a "/" it matches file names anywhere (e.g. "*.tsx"); with one it is matched against the path from the search folder (e.g. "src/**/*.ts").',
                    ),
                type: z
                    .enum(Object.keys(FILE_TYPES) as [FileType, ...FileType[]])
                    .optional()
                    .describe("Only search files of this language"),
                case_insensitive: z.boolean().optional(),
                multiline: z
                    .boolean()
                    .optional()
                    .describe("Let matches span lines: . also matches line breaks, and ^ and $ match at every line"),
                context: z.number().int().min(0).max(20).optional().describe("Lines of context around each match"),
                output_mode: z
                    .enum(["content", "files_with_matches", "count"])
                    .optional()
                    .describe("Default: files_with_matches. count gives the number of matching lines per file"),
                head_limit: z
                    .number()
                    .int()
                    .positive()
                    .optional()
                    .describe(`Max output lines (default ${DEFAULT_LIMIT})`),
                offset: z.number().int().min(0).optional().describe("Output lines to skip"),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({
            pattern,
            path: target = ".",
            glob,
            type,
            case_insensitive,
            multiline = false,
            context = 0,
            output_mode: mode = "files_with_matches",
            head_limit = DEFAULT_LIMIT,
            offset = 0,
        }) =>
            run(async () => {
                const flags = case_insensitive ? "i" : "";
                new RegExp(pattern, flags); // Reject an invalid pattern here, before any file is touched.
                const base = await resolveInWorkspace(target);
                const listed = (await stat(base)).isFile() ? [base] : await listFiles(base, glob && anyDepth(glob));
                const files = await searchableFiles(type ? listed.filter((file) => hasType(file, type)) : listed);

                // One more than needed, so we can tell whether results were cut off.
                const limit = offset + head_limit + 1;
                const { lines, timedOut } = await grepFiles({ files, pattern, flags, multiline, context, mode, limit });

                const shown: string[] = [];
                let size = 0;
                for (const line of lines.slice(offset, offset + head_limit)) {
                    size += line.length + 1;
                    if (size > MAX_OUTPUT_CHARS) break;
                    shown.push(line);
                }
                const end = offset + shown.length;

                const notes: string[] = [];
                if (end < lines.length) notes.push(`(more results; pass offset ${end} to continue)`);
                if (timedOut) {
                    notes.push(
                        "(stopped after 20s, results are incomplete: simplify the pattern, or narrow path, glob or type)",
                    );
                }
                if (shown.length === 0) shown.push(offset > 0 && lines.length > 0 ? "No more matches." : "No matches.");
                return notes.length > 0 ? `${shown.join("\n")}\n\n${notes.join("\n")}` : shown.join("\n");
            }),
    );
}
