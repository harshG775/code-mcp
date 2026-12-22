import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { WriteStream } from "node:fs";
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { askForApproval, requiresBashApproval } from "./approvals";
import { resolveExecutable } from "./executables";
import { run } from "./result";
import { createSpill } from "./spill";
import type { WorkspaceContext } from "./workspace";

const DEFAULT_TIMEOUT_MS = 120_000;
const MAX_TIMEOUT_MS = 600_000;
const MAX_OUTPUT_CHARS = 30_000;
const HEAD_CHARS = 10_000;
const TAIL_CHARS = 20_000;
/** In-memory rolling buffer per command. Anything beyond is only in the saved output file. */
const MAX_BUFFERED_CHARS = 1_000_000;
const FINISHED_TASK_TTL_MS = 30 * 60_000;
/** Background commands are stopped after this long, so an approved command cannot run forever. */
const BACKGROUND_MAX_MS = 60 * 60_000;
/** How long to wait for output pipes to close after the shell exits (a leftover daemon can hold them open). */
const EXIT_GRACE_MS = 500;
const PID_MARKER = "__MCP_PID__";
/** Server secrets must never be visible to commands the model runs. */
const SECRET_ENV_KEYS = ["BETTER_AUTH_SECRET"];

type Task = {
    userId: string;
    id: string;
    child: ChildProcess;
    /** First HEAD_CHARS of output, kept even after the rolling buffer moves on. */
    head: string;
    output: string;
    total: number;
    /** Characters of the total that the model has already been shown (for bash_output). */
    shown: number;
    spill?: { path: string; stream: WriteStream };
    /** Windows only: the shell's MSYS pid, needed to kill its whole process group. */
    msysPid?: string;
    pidBuffer: string | null;
    exitCode: number | null;
    /** Set when we killed it (timeout or kill_task), so the exit code is not misleading. */
    killed: boolean;
    done: boolean;
    finished: Promise<void>;
};

const tasks = new Map<string, Task>();

function childEnv(): NodeJS.ProcessEnv {
    const env = { ...process.env };
    for (const key of SECRET_ENV_KEYS) delete env[key];
    return env;
}

function record(task: Task, text: string) {
    if (text === "") return;
    const before = task.output;
    task.total += text.length;

    if (task.head.length < HEAD_CHARS) task.head += text.slice(0, HEAD_CHARS - task.head.length);

    if (task.spill) {
        task.spill.stream.write(text);
    } else if (task.total > MAX_OUTPUT_CHARS) {
        try {
            task.spill = createSpill(task.userId, task.id);
            task.spill.stream.write(before + text);
        } catch {
            // No disk space or permissions: the in-memory head and tail still work.
        }
    }

    task.output += text;
    if (task.output.length > MAX_BUFFERED_CHARS) task.output = task.output.slice(-MAX_BUFFERED_CHARS);
}

/** On Windows the first stdout line is our `__MCP_PID__<pid>` marker; consume it instead of showing it. */
function receiveStdout(task: Task, text: string) {
    if (task.pidBuffer === null) return record(task, text);

    task.pidBuffer += text;
    const match = task.pidBuffer.match(new RegExp(`^${PID_MARKER}(\\d+)\\r?\\n`));
    if (match) {
        task.msysPid = match[1];
        const rest = task.pidBuffer.slice(match[0].length);
        task.pidBuffer = null;
        return record(task, rest);
    }
    // Not (yet) the marker: give up waiting once it can't be one.
    if (task.pidBuffer.length > 64 || !PID_MARKER.startsWith(task.pidBuffer.slice(0, PID_MARKER.length))) {
        const buffered = task.pidBuffer;
        task.pidBuffer = null;
        record(task, buffered);
    }
}

function startTask(userId: string, root: string, command: string): Task {
    const windows = process.platform === "win32";
    // Git Bash on Windows loses parent/child links between processes, so a plain process-tree kill misses
    // some children. The shell reports its own pid so we can kill its process group from inside MSYS.
    const script = windows ? `echo "${PID_MARKER}$$"\n${command}` : command;

    const child = spawn(resolveExecutable("bash"), ["-c", script], {
        cwd: root,
        env: childEnv(),
        stdio: ["ignore", "pipe", "pipe"],
        detached: !windows,
        windowsHide: true,
    });

    const task: Task = {
        userId,
        id: randomUUID().slice(0, 8),
        child,
        head: "",
        output: "",
        total: 0,
        shown: 0,
        pidBuffer: windows ? "" : null,
        exitCode: null,
        killed: false,
        done: false,
        finished: Promise.resolve(),
    };

    child.stdout?.on("data", (chunk: Buffer) => receiveStdout(task, chunk.toString("utf8")));
    child.stderr?.on("data", (chunk: Buffer) => record(task, chunk.toString("utf8")));

    task.finished = new Promise<void>((resolve) => {
        const finish = (code: number | null) => {
            if (task.done) return;
            task.exitCode = code;
            task.done = true;
            task.spill?.stream.end();
            resolve();
        };
        child.once("error", (error) => {
            record(task, `\n${error.message}`);
            finish(null);
        });
        child.once("close", finish);
        // A daemon started by the command can keep the pipes open forever; don't wait for it.
        child.once("exit", (code) => {
            setTimeout(() => {
                child.stdout?.destroy();
                child.stderr?.destroy();
                finish(code);
            }, EXIT_GRACE_MS).unref();
        });
    });
    return task;
}

function runQuietly(command: string, args: string[]): Promise<void> {
    return new Promise((resolve) => {
        const proc = spawn(command, args, { stdio: "ignore", windowsHide: true });
        proc.once("error", () => resolve());
        proc.once("exit", () => resolve());
    });
}

async function killTask(task: Task) {
    task.killed = true;
    const pid = task.child.pid;
    if (pid === undefined) return;

    if (process.platform === "win32") {
        if (task.msysPid) await runQuietly(resolveExecutable("bash"), ["-c", `kill -9 -- -${task.msysPid}`]);
        await runQuietly("taskkill", ["/pid", String(pid), "/T", "/F"]);
        return;
    }
    try {
        process.kill(-pid, "SIGKILL");
    } catch {
        task.child.kill("SIGKILL");
    }
}

function savedNote(task: Task): string {
    return task.spill
        ? ` The full output is saved at ${task.spill.path}; read it with read_file (offset and limit work).`
        : "";
}

function startAndEnd(head: string, tail: string, omittedBetween: number, note: string): string {
    const headEnd = head.lastIndexOf("\n");
    const tailStart = tail.indexOf("\n");
    const shownHead = headEnd === -1 ? head : head.slice(0, headEnd);
    const shownTail = tailStart === -1 ? tail : tail.slice(tailStart + 1);
    const omitted = omittedBetween + (head.length - shownHead.length) + (tail.length - shownTail.length);
    return `${shownHead}\n\n[... ${omitted} characters omitted.${note} ...]\n\n${shownTail}`;
}

function presentAll(task: Task): string {
    if (task.total <= MAX_OUTPUT_CHARS) return task.output;
    const tail = task.output.slice(-TAIL_CHARS);
    return startAndEnd(task.head, tail, task.total - task.head.length - tail.length, savedNote(task));
}

function takeFresh(task: Task): string {
    const bufferStart = task.total - task.output.length;
    const from = Math.max(task.shown, bufferStart);
    const lost = from - task.shown;
    const fresh = task.output.slice(from - bufferStart);
    task.shown = task.total;

    const lostNote =
        lost > 0 ? `[${lost} characters scrolled out of memory before this call.${savedNote(task)}]\n` : "";
    if (fresh.length <= MAX_OUTPUT_CHARS) return lostNote + fresh;
    const head = fresh.slice(0, HEAD_CHARS);
    const tail = fresh.slice(-TAIL_CHARS);
    return lostNote + startAndEnd(head, tail, fresh.length - head.length - tail.length, savedNote(task));
}

function ownedTask(userId: string, id: string): Task {
    const task = tasks.get(id);
    if (!task || task.userId !== userId) throw new Error(`No such task: ${id}`);
    return task;
}

export function registerShellTools(server: McpServer, { userId, getRoot, signal: requestSignal }: WorkspaceContext) {
    server.registerTool(
        "bash",
        {
            title: "Run Shell Command",
            description:
                "Run a bash command in the workspace root. The user may need to approve each command in the web UI first. Waits for it to finish (default 120s timeout, max 600s) unless run_in_background is set, in which case it returns a task id for bash_output and kill_task. Very long output is returned as its start and end, and the full output is saved to a file you can read with read_file.",
            inputSchema: z.object({
                command: z.string().min(1),
                timeout: z.number().int().positive().max(MAX_TIMEOUT_MS).optional().describe("Timeout in milliseconds"),
                run_in_background: z.boolean().optional(),
            }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true },
        },
        ({ command, timeout = DEFAULT_TIMEOUT_MS, run_in_background = false }, ctx) =>
            run(async () => {
                const root = await getRoot();
                if (await requiresBashApproval(userId)) {
                    const signals = [ctx.mcpReq.signal, requestSignal].filter((x): x is AbortSignal => x !== undefined);
                    const answer = await askForApproval(userId, command, root, AbortSignal.any(signals));
                    if (answer === "cancelled")
                        throw new Error("The request was cancelled before approval. The command was not run.");
                    if (answer === "denied") throw new Error("The user denied this command.");
                    if (answer === "timeout") {
                        throw new Error(
                            "The user did not approve this command within 2 minutes. Ask them to approve it in the web UI, then try again.",
                        );
                    }
                }
                const task = startTask(userId, root, command);

                if (run_in_background) {
                    tasks.set(task.id, task);
                    setTimeout(() => {
                        if (!task.done) void killTask(task);
                    }, BACKGROUND_MAX_MS).unref();
                    void task.finished.then(() =>
                        setTimeout(() => tasks.delete(task.id), FINISHED_TASK_TTL_MS).unref(),
                    );
                    return `Started background task ${task.id}. Use bash_output to read its output and kill_task to stop it.`;
                }

                let timedOut = false;
                const timer = setTimeout(() => {
                    timedOut = true;
                    void killTask(task);
                }, timeout);
                await task.finished;
                clearTimeout(timer);

                const body = presentAll(task) || "(no output)";
                if (timedOut) return `${body}\n\nCommand timed out after ${timeout}ms and was killed.`;
                return task.exitCode === 0 ? body : `${body}\n\nExit code: ${task.exitCode}`;
            }),
    );

    server.registerTool(
        "bash_output",
        {
            title: "Read Background Command Output",
            description: "Return output produced by a background bash command since the last call, plus its status.",
            inputSchema: z.object({ task_id: z.string().min(1) }),
            annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: false, openWorldHint: false },
        },
        ({ task_id }) =>
            run(async () => {
                const task = ownedTask(userId, task_id);
                const fresh = takeFresh(task);
                const status = !task.done
                    ? "still running"
                    : task.killed
                      ? "stopped"
                      : `exited with code ${task.exitCode}`;
                return `${fresh || "(no new output)"}\n\n[task ${task_id}: ${status}]`;
            }),
    );

    server.registerTool(
        "kill_task",
        {
            title: "Stop Background Command",
            description: "Stop a background bash command, and everything it started, by its task id.",
            inputSchema: z.object({ task_id: z.string().min(1) }),
            annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
        },
        ({ task_id }) =>
            run(async () => {
                const task = ownedTask(userId, task_id);
                if (task.done) return `Task ${task_id} had already finished.`;
                await killTask(task);
                await Promise.race([task.finished, new Promise((resolve) => setTimeout(resolve, 3000))]);
                return task.done
                    ? `Stopped task ${task_id}.`
                    : `Sent kill to task ${task_id}, but it has not exited yet.`;
            }),
    );
}
