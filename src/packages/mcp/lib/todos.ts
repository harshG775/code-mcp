export const TODO_STATUSES = ["pending", "in_progress", "completed"] as const;
export type Todo = { content: string; status: (typeof TODO_STATUSES)[number] };

const MARKS = { pending: "[ ]", in_progress: "[>]", completed: "[x]" };

// The server is built anew for every request, so the list lives here. It is lost when the server stops.
const state = globalThis as typeof globalThis & { __codemcpTodos?: Todo[] };

export function setTodos(todos: Todo[]) {
    state.__codemcpTodos = todos;
}

export function renderTodos(): string {
    return (state.__codemcpTodos ?? []).map((todo) => `${MARKS[todo.status]} ${todo.content}`).join("\n");
}
