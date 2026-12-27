import type { McpServer, ServerContext } from "@modelcontextprotocol/server";
import { z } from "zod";
import { noteCall } from "../../lib/call-log";
import { requirePermission } from "../../lib/permissions";
import { run } from "../../lib/result";
import { elapsedSeconds, lastLine, presentAll, startTask, type Task, waitForTask } from "../../lib/tasks";
import { workspaceRoot } from "../../lib/workspace";

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_TIMEOUT_MS = 600_000;
const PROGRESS_INTERVAL_MS = 1000;

/** Tells the client how far the command is, if it asked to know. Returns a function that stops it. */
function reportProgress(task: Task, { mcpReq }: ServerContext): () => void {
    const progressToken = mcpReq._meta?.progressToken;
    if (progressToken === undefined) return () => {};
    let progress = 0;
    const timer = setInterval(() => {
        const message = `${elapsedSeconds(task)}s: ${lastLine(task) || "(no output yet)"}`;
        mcpReq
            .notify({ method: "notifications/progress", params: { progressToken, progress: ++progress, message } })
            .catch(() => clearInterval(timer));
    }, PROGRESS_INTERVAL_MS);
    return () => clearInterval(timer);
}

export function registerBash(server: McpServer) {
    server.registerTool(
        "bash",
        {
            title: "Run Shell Command",
            description: `Run a bash command: builds, tests, git, package managers. Every call starts a new shell in the workspace root, so cd and variables do not carry over; chain with && instead. No input can be typed, so pass flags like --yes. The user may be asked to approve the command first; if it is refused, do not reword it to try again.
For files use the dedicated tools: read_file, edit_file, list_dir, glob and grep, not cat, sed, ls, find or grep.
Waits for the command to end. If it is still running after timeout (default 120s, max 600s) it is not killed: it continues in the background and you get its task id for bash_output and kill_task. For dev servers and other commands that do not end, set run_in_background. Every command is stopped after 60 minutes. Processes a command leaves running, e.g. with &, stay listed until they end or you stop them with kill_task.
Output over 30,000 characters is returned as its start and end, and saved in full to a file for read_file. A failed command ends with its exit code.`,
            inputSchema: z.object({
                command: z.string().min(1),
                timeout: z
                    .number()
                    .int()
                    .positive()
                    .max(MAX_TIMEOUT_MS)
                    .optional()
                    .describe("Milliseconds to wait before the command continues in the background"),
                run_in_background: z.boolean().optional().describe("Return a task id at once instead of waiting"),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
        },
        ({ command, timeout = DEFAULT_TIMEOUT_MS, run_in_background = false }, ctx) =>
            run(async () => {
                await requirePermission({ command, signal: ctx.mcpReq.signal });
                const task = startTask(workspaceRoot(), command);
                if (run_in_background) {
                    return `Started background task ${task.id}. Use bash_output to read its output and kill_task to stop it.`;
                }

                const stopProgress = reportProgress(task, ctx);
                // If the client goes away the command keeps running, and list_tasks finds it again.
                await waitForTask(task, timeout, ctx.mcpReq.signal);
                stopProgress();
                // Nobody will see this reply, so leave the output for bash_output.
                if (ctx.mcpReq.signal.aborted) return `The request was cancelled. The command is task ${task.id}.`;

                const body = presentAll(task) || "(no output)";
                if (!task.done) {
                    return `${body}\n\nStill running after ${timeout}ms, now in the background as task ${task.id}. Use bash_output to read the rest, or kill_task to stop it.`;
                }
                noteCall({ exitCode: task.exitCode });
                if (task.killed) return `${body}\n\nThe command was stopped.`;
                const result = task.exitCode === 0 ? body : `${body}\n\nExit code: ${task.exitCode}`;
                return task.leftovers
                    ? `${result}\n\nIt left processes running, as task ${task.id}. Stop them with kill_task when no longer needed.`
                    : result;
            }),
    );
}
