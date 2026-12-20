import type { ToolCallEvent } from "./events";

/** Calls closer together than this (same project and app) read as one piece of work. */
export const GROUP_GAP_MS = 90_000;

export type CallGroup = {
    /** Id of the oldest call: stays the same as newer calls join the group. */
    key: string;
    workspaceName: string | null;
    clientName: string;
    /** Oldest first, the order things happened in. */
    calls: ToolCallEvent[];
};

/** Splits calls (newest first) into bursts of activity, newest burst first. */
export function groupCalls(calls: ToolCallEvent[]): CallGroup[] {
    const groups: CallGroup[] = [];
    for (const call of calls) {
        const current = groups.at(-1);
        const oldest = current?.calls[0];
        const joins =
            current &&
            oldest &&
            current.clientName === call.clientName &&
            current.workspaceName === call.workspaceName &&
            oldest.startedAt - call.startedAt <= GROUP_GAP_MS;

        if (joins) current.calls.unshift(call);
        else
            groups.push({
                key: call.id,
                workspaceName: call.workspaceName,
                clientName: call.clientName,
                calls: [call],
            });
    }
    // Each group's key must be its oldest call, which is the last one added.
    for (const group of groups) group.key = group.calls[0].id;
    return groups;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Ran 3 commands, read 2 files" */
export function summarize(calls: ToolCallEvent[]): string {
    const count = (...tools: string[]) => calls.filter((c) => tools.includes(c.tool)).length;
    const parts = [
        [count("bash"), (n: number) => `ran ${plural(n, "command", "commands")}`],
        [count("read_file"), (n: number) => `read ${plural(n, "file", "files")}`],
        [count("write_file"), (n: number) => `wrote ${plural(n, "file", "files")}`],
        [count("edit_file"), (n: number) => `edited ${plural(n, "file", "files")}`],
        [count("glob", "grep"), (n: number) => `searched ${plural(n, "time", "times")}`],
        [
            count("bash_output", "kill_task"),
            (n: number) => `managed ${plural(n, "background task", "background tasks")}`,
        ],
    ] as const;

    const text = parts
        .filter(([n]) => n > 0)
        .map(([n, describe]) => describe(n))
        .join(", ");
    return text.charAt(0).toUpperCase() + text.slice(1);
}

export function groupHealth(calls: ToolCallEvent[]) {
    return {
        failed: calls.filter((c) => c.status === "error").length,
        denied: calls.filter((c) => c.status === "denied").length,
        running: calls.filter((c) => c.status === "running").length,
    };
}

export const TOOL_TITLES: Record<string, string> = {
    read_file: "Read file",
    write_file: "Write file",
    edit_file: "Edit file",
    glob: "Find files",
    grep: "Search",
    bash: "Bash",
    bash_output: "Background output",
    kill_task: "Stop task",
};

export function dayLabel(timestamp: number, now: number): string {
    const day = (t: number) => new Date(t).toDateString();
    if (day(timestamp) === day(now)) return "Today";
    if (day(timestamp) === day(now - 24 * 60 * 60_000)) return "Yesterday";
    return new Date(timestamp).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}
