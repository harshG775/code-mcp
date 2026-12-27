import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { gitStatus } from "../../lib/git";
import { run } from "../../lib/result";
import { workspaceRoot } from "../../lib/workspace";

const MAX_LINES = 500;

export function registerGitStatus(server: McpServer) {
    server.registerTool(
        "git_status",
        {
            title: "Git Status",
            description:
                "Show the current git branch and changed files, in git's short format: first column staged, second column not staged, ?? for untracked. To see the changes use git_diff. For anything that changes the repo, such as add and commit, use bash.",
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        () =>
            run(async () => {
                const lines = (await gitStatus(workspaceRoot())).trimEnd().split("\n");
                if (lines.length === 1) return `${lines[0]}\n(no changes)`;
                const more = lines.length - MAX_LINES;
                return more > 0
                    ? `${lines.slice(0, MAX_LINES).join("\n")}\n\n(${more} more not shown)`
                    : lines.join("\n");
            }),
    );
}
