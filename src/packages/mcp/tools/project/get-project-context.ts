import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { gitStatus } from "../../lib/git";
import { listFolder } from "../../lib/list-folder";
import { describePermissions } from "../../lib/permissions";
import { run } from "../../lib/result";
import { readText } from "../../lib/text-file";
import { renderTodos } from "../../lib/todos";
import { searchableFiles, workspaceRoot } from "../../lib/workspace";

const GUIDES = ["CLAUDE.md", "AGENTS.md"];
const MAX_GUIDE_CHARS = 16_000;
const MAX_STATUS_LINES = 50;
const MAX_ENTRIES = 100;

async function readGuides(root: string): Promise<string[]> {
    const sections: string[] = [];
    for (const { abs, rel } of await searchableFiles(GUIDES.map((name) => path.join(root, name)))) {
        const text = await readText(abs).then(
            (file) => file.text.trim(),
            () => "",
        );
        if (text === "") continue;
        const cut = text.length > MAX_GUIDE_CHARS;
        sections.push(
            `## ${rel}\n${cut ? `${text.slice(0, MAX_GUIDE_CHARS)}\n(cut off; use read_file for the rest)` : text}`,
        );
    }
    return sections;
}

async function describeGit(root: string): Promise<string> {
    const status = await gitStatus(root).catch(() => null);
    if (status === null) return "(not a git repository)";
    const lines = status.trimEnd().split("\n");
    if (lines.length === 1) return `${lines[0]}\n(no changes)`;
    const more = lines.length - MAX_STATUS_LINES;
    return more > 0
        ? `${lines.slice(0, MAX_STATUS_LINES).join("\n")}\n(${more} more; use git_status)`
        : lines.join("\n");
}

export function registerGetProjectContext(server: McpServer) {
    server.registerTool(
        "get_project_context",
        {
            title: "Get Project Context",
            description:
                "Get an overview of the project in one call: workspace path, platform, git branch and changes, top-level files, the current todo list, and the project's own instructions from CLAUDE.md and AGENTS.md. Call this first in a new conversation, before searching or editing, and follow the project instructions it returns.",
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        () =>
            run(async () => {
                const root = workspaceRoot();
                const [permissions, git, files, guides] = await Promise.all([
                    describePermissions(),
                    describeGit(root),
                    listFolder(root, MAX_ENTRIES),
                    readGuides(root),
                ]);
                const todos = renderTodos();
                return [
                    `Workspace: ${root}\nPlatform: ${process.platform}\nPermissions: ${permissions}`,
                    `## Git\n${git}`,
                    `## Top-level files\n${files}`,
                    ...(todos ? [`## Todos\n${todos}`] : []),
                    ...guides,
                ].join("\n\n");
            }),
    );
}
