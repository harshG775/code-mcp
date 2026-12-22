import { execFile } from "node:child_process";
import { glob as fsGlob, readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { resolveExecutable } from "./executables";
import { findMatches } from "./grep-matcher";
import { isSecretFile } from "./protected-paths";
import { run } from "./result";
import { isInside, relativeToWorkspace, resolveInWorkspace, type WorkspaceContext } from "./workspace";

const EXCLUDE = ["**/node_modules", "**/.git"];
const GLOB_CAP = 100;
const GREP_DEFAULT_LIMIT = 250;

/** A glob without a slash matches file names at any depth, like ripgrep's --glob. */
function grepPattern(fileGlob: string | undefined): string {
    if (!fileGlob) return "**/*";
    return fileGlob.includes("/") ? fileGlob : `**/${fileGlob}`;
}

const SKIPPED_DIRS = new Set(["node_modules", ".git"]);

function gitFiles(cwd: string): Promise<string[] | null> {
    return new Promise((resolve) => {
        execFile(
            resolveExecutable("git"),
            // Repo config can name programs for git to run; turn off the one ls-files would honour.
            [
                "-c",
                "core.fsmonitor=false",
                "--no-optional-locks",
                "ls-files",
                "-z",
                "--cached",
                "--others",
                "--exclude-standard",
            ],
            { cwd, maxBuffer: 256 * 1024 * 1024, windowsHide: true },
            (error, stdout) => resolve(error ? null : stdout.split("\0").filter(Boolean)),
        );
    });
}

/** Files matching `pattern` under `cwd`. Inside a git repo, files ignored by .gitignore are left out. */
async function listFiles(cwd: string, pattern: string): Promise<string[]> {
    const tracked = await gitFiles(cwd);
    if (tracked) {
        return tracked
            .filter((rel) => !rel.split("/").some((part) => SKIPPED_DIRS.has(part)))
            .filter((rel) => path.posix.matchesGlob(rel, pattern))
            .map((rel) => path.resolve(cwd, rel));
    }

    const found: string[] = [];
    for await (const rel of fsGlob(pattern, { cwd, exclude: EXCLUDE })) found.push(path.resolve(cwd, rel));
    return found;
}

/** Symlinks can point outside the workspace, so a listed file only counts if its real location is inside. */
async function isRealInside(realRoot: string, abs: string): Promise<boolean> {
    const real = await realpath(abs).catch(() => null);
    return real !== null && isInside(realRoot, real);
}

export function registerSearchTools(server: McpServer, { getRoot }: WorkspaceContext) {
    server.registerTool(
        "glob",
        {
            title: "Find Files",
            description: `Find files by glob pattern (e.g. "src/**/*.ts"). Results are sorted by modification time, newest first, and capped at ${GLOB_CAP}. node_modules, .git and anything in .gitignore are skipped.`,
            inputSchema: z.object({
                pattern: z.string().min(1).describe("Glob pattern"),
                path: z.string().optional().describe("Directory to search in (default: workspace root)"),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({ pattern, path: dir = "." }) =>
            run(async () => {
                const root = await getRoot();
                const base = await resolveInWorkspace(root, dir);
                const realRoot = await realpath(root);
                const entries: { abs: string; mtimeMs: number }[] = [];
                for (const abs of await listFiles(base, pattern)) {
                    const info = await stat(abs).catch(() => null);
                    if (info?.isFile() && (await isRealInside(realRoot, abs)))
                        entries.push({ abs, mtimeMs: info.mtimeMs });
                }
                if (entries.length === 0) return "No files matched.";

                entries.sort((a, b) => b.mtimeMs - a.mtimeMs);
                const shown = await Promise.all(
                    entries.slice(0, GLOB_CAP).map((e) => relativeToWorkspace(root, e.abs)),
                );
                const more = entries.length - shown.length;
                return more > 0
                    ? `${shown.join("\n")}\n\n(${more} more not shown; narrow the pattern)`
                    : shown.join("\n");
            }),
    );

    server.registerTool(
        "grep",
        {
            title: "Search File Contents",
            description:
                "Search file contents with a JavaScript regular expression. Optionally restrict files with a glob, show context lines, and choose the output mode.",
            inputSchema: z.object({
                pattern: z.string().min(1).describe("Regular expression to search for"),
                path: z.string().optional().describe("File or directory to search (default: workspace root)"),
                glob: z
                    .string()
                    .optional()
                    .describe(
                        'Only search files matching this glob. Without a "/" it matches file names anywhere (e.g. "*.tsx"); with one it is matched against the path from the search root (e.g. "src/**/*.ts").',
                    ),
                case_insensitive: z.boolean().optional(),
                context: z.number().int().min(0).max(20).optional().describe("Lines of context around each match"),
                output_mode: z
                    .enum(["content", "files_with_matches", "count"])
                    .optional()
                    .describe("Default: files_with_matches"),
                head_limit: z
                    .number()
                    .int()
                    .positive()
                    .optional()
                    .describe(`Max output lines/entries (default ${GREP_DEFAULT_LIMIT})`),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({
            pattern,
            path: target = ".",
            glob: fileGlob,
            case_insensitive,
            context = 0,
            output_mode = "files_with_matches",
            head_limit = GREP_DEFAULT_LIMIT,
        }) =>
            run(async () => {
                const root = await getRoot();
                const flags = case_insensitive ? "i" : "";
                new RegExp(pattern, flags); // Reject an invalid pattern here, before any file is touched.
                const base = await resolveInWorkspace(root, target);
                const files = (await stat(base)).isFile() ? [base] : await listFiles(base, grepPattern(fileGlob));

                const realRoot = await realpath(root);
                const searchable: string[] = [];
                for (const abs of files) {
                    if (isSecretFile(path.basename(abs))) continue;
                    if (!(await stat(abs).catch(() => null))?.isFile()) continue;
                    if (await isRealInside(realRoot, abs)) searchable.push(abs);
                }

                // One more than the limit, so we can tell whether results were cut off.
                const matches = await findMatches(searchable, pattern, flags, head_limit + 1);
                const out: string[] = [];
                let truncated = matches.size > head_limit;

                for (const [abs, hits] of matches) {
                    if (out.length >= head_limit) {
                        truncated = true;
                        break;
                    }
                    const rel = await relativeToWorkspace(root, abs);
                    if (output_mode === "files_with_matches") {
                        out.push(rel);
                    } else if (output_mode === "count") {
                        out.push(`${rel}:${hits.length}`);
                    } else {
                        const lines = (await readFile(abs, "utf8")).split(/\r?\n/);
                        const shown = new Set<number>();
                        for (const hit of hits) {
                            for (
                                let i = Math.max(0, hit - context);
                                i <= Math.min(lines.length - 1, hit + context);
                                i++
                            ) {
                                shown.add(i);
                            }
                        }
                        const hitSet = new Set(hits);
                        let previous = -2;
                        for (const i of [...shown].sort((x, y) => x - y)) {
                            if (context > 0 && previous !== -2 && i > previous + 1) out.push("--");
                            out.push(
                                `${rel}${hitSet.has(i) ? ":" : "-"}${i + 1}${hitSet.has(i) ? ":" : "-"}${lines[i]}`,
                            );
                            previous = i;
                        }
                    }
                }

                if (out.length === 0) return "No matches.";
                const limited = out.slice(0, head_limit).join("\n");
                return truncated || out.length > head_limit
                    ? `${limited}\n\n(output truncated at ${head_limit})`
                    : limited;
            }),
    );
}
