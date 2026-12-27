import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { run } from "../../lib/result";
import { describeStatus, getTask, presentAll, takeFresh, waitForTask } from "../../lib/tasks";

const MAX_WAIT_SECONDS = 60;

export function registerBashOutput(server: McpServer) {
    server.registerTool(
        "bash_output",
        {
            title: "Read Background Command Output",
            description: `Read the output of a command started with bash since the last call, and whether it is still running. For a command you expect to end, set wait_seconds instead of calling again and again. Set full to read everything from the start, e.g. when an earlier reply was lost. Results are kept for 30 minutes after a command ends.`,
            inputSchema: z.object({
                task_id: z.string().min(1).describe("Task id from bash or list_tasks"),
                wait_seconds: z
                    .number()
                    .min(0)
                    .max(MAX_WAIT_SECONDS)
                    .optional()
                    .describe("Wait up to this long for the command to end (default 0)"),
                full: z.boolean().optional().describe("Return all output, not only what is new"),
            }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        },
        ({ task_id, wait_seconds = 0, full = false }, ctx) =>
            run(async () => {
                const task = getTask(task_id);
                await waitForTask(task, wait_seconds * 1000, ctx.mcpReq.signal);
                const status = `[task ${task_id}: ${describeStatus(task)}]`;
                if (ctx.mcpReq.signal.aborted) return status;
                const output = full ? presentAll(task) : takeFresh(task);
                return `${output || (full ? "(no output)" : "(no new output)")}\n\n${status}`;
            }),
    );
}
