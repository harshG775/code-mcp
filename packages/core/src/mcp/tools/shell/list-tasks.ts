import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { run } from "../../lib/result";
import { describeStatus, listTasks } from "../../lib/tasks";

const MAX_FINISHED = 20;

export function registerListTasks(server: McpServer) {
    server.registerTool(
        "list_tasks",
        {
            title: "List Commands",
            description: `List commands started with bash: all that still have processes running, and the last ${MAX_FINISHED} that ended within 30 minutes. Use it to find a task id again, e.g. after a bash call was cut off, and then read the result with bash_output.`,
            inputSchema: z.object({}),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        () =>
            run(async () => {
                const tasks = listTasks();
                const shown = [
                    ...tasks.filter((task) => !task.done || task.leftovers),
                    ...tasks.filter((task) => task.done && !task.leftovers).slice(0, MAX_FINISHED),
                ];
                if (shown.length === 0) return "No commands.";
                return shown
                    .map((task) => {
                        const command = task.command.replace(/\s+/g, " ");
                        const short = command.length > 120 ? `${command.slice(0, 120)}...` : command;
                        return `${task.id}  ${describeStatus(task)}: ${short}`;
                    })
                    .join("\n");
            }),
    );
}
