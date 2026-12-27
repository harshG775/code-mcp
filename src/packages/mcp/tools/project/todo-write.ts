import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { run } from "../../lib/result";
import { renderTodos, setTodos, TODO_STATUSES } from "../../lib/todos";

export function registerTodoWrite(server: McpServer) {
    server.registerTool(
        "todo_write",
        {
            title: "Update Todo List",
            description:
                "Keep a todo list for work with three or more steps; skip it for simple tasks. Each call replaces the whole list, so always send every item. Keep one item in_progress at a time, and mark it completed as soon as it is done and checked. get_project_context shows the current list. The list is kept in memory, shared by all connected apps, and lost when the server restarts.",
            inputSchema: z.object({
                todos: z
                    .array(z.object({ content: z.string().min(1).max(500), status: z.enum(TODO_STATUSES) }))
                    .max(100),
            }),
            annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
        },
        ({ todos }) =>
            run(async () => {
                setTodos(todos);
                return renderTodos() || "The todo list is empty.";
            }),
    );
}
