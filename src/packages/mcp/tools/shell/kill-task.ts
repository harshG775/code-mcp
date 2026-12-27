import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { run } from "../../lib/result";
import { getTask, killTask, waitForTask } from "../../lib/tasks";

export function registerKillTask(server: McpServer) {
    server.registerTool(
        "kill_task",
        {
            title: "Stop Command",
            description:
                "Stop a running bash command, and everything it started, by its task id. Its output so far can still be read with bash_output. Stop dev servers and watchers you started once you no longer need them.",
            inputSchema: z.object({ task_id: z.string().min(1).describe("Task id from bash or list_tasks") }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
        },
        ({ task_id }, ctx) =>
            run(async () => {
                const task = getTask(task_id);
                if (task.done && !task.leftovers) return `Task ${task_id} had already finished.`;
                await killTask(task);
                await waitForTask(task, 3000, ctx.mcpReq.signal);
                return task.done && !task.leftovers
                    ? `Stopped task ${task_id}.`
                    : `Sent kill to task ${task_id}, but it has not exited yet.`;
            }),
    );
}
