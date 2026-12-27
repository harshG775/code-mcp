import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { gitDiff } from "../../lib/git";
import { run } from "../../lib/result";
import { isSecret, relativeToWorkspace, resolveInWorkspace, workspaceRoot } from "../../lib/workspace";

const MAX_OUTPUT_CHARS = 40_000;

export function registerGitDiff(server: McpServer) {
    server.registerTool(
        "git_diff",
        {
            title: "Git Diff",
            description: `Show changes as a git diff. By default the changes that are not staged yet; set staged for the staged ones, or ref to compare with a commit or branch, e.g. "HEAD" for staged and unstaged together, or "main...HEAD" for what a branch added.
Untracked files are not included: find them with git_status and read them with read_file. Output is cut at ${MAX_OUTPUT_CHARS} characters; pass path to see one file or folder.`,
            inputSchema: z.object({
                path: z.string().optional().describe("Only this file or folder"),
                staged: z.boolean().optional(),
                ref: z
                    .string()
                    .regex(/^\w[\w./@{}^~+-]*$/, "Not a commit, branch or range")
                    .optional()
                    .describe("Commit, branch or range to compare with"),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({ path: target = ".", staged, ref }) =>
            run(async () => {
                const abs = await resolveInWorkspace(target);
                if (await isSecret(abs)) throw new Error("Showing changes in secret files is blocked.");
                const diff = await gitDiff(workspaceRoot(), { file: await relativeToWorkspace(abs), staged, ref });
                if (diff.trim() === "") return "(no changes)";
                return diff.length > MAX_OUTPUT_CHARS
                    ? `${diff.slice(0, MAX_OUTPUT_CHARS)}\n\n(cut off, ${diff.length} characters in total; pass path to see one file)`
                    : diff;
            }),
    );
}
