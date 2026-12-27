import { execFile, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import type { WriteStream } from "node:fs";
import { resolveBash } from "./executables";
import { killGroup, killGroupsSync, processGroups } from "./process-groups";
import { createSpill } from "./spill";
import { removeRecord, saveRecord } from "./task-records";

/** Without the address and port of this server, which a dev server started by a command would take over. */
const commandEnv = () =>
    Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(HOST|PORT|NITRO_.*)$/i.test(name)));

const MAX_OUTPUT_CHARS = 30_000;
const HEAD_CHARS = 10_000;
const TAIL_CHARS = 20_000;
/** In-memory rolling buffer per command. Anything beyond is only in the saved output file. */
const MAX_BUFFERED_CHARS = 1_000_000;
const FINISHED_TASK_TTL_MS = 30 * 60_000;
/** Every command is stopped after this long, so none can run forever. */
const MAX_RUN_MS = 60 * 60_000;
/** How long to wait for output pipes to close after the shell exits (a leftover daemon can hold them open). */
const EXIT_GRACE_MS = 500;
const LEFTOVER_CHECK_MS = 15_000;
const PID_MARKER = "__MCP_PID__";

export type Task = {
    id: string;
    command: string;
    startedAt: number;
    endedAt?: number;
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
    /** Set when we killed it, so the exit code is not misleading. */
    killed: boolean;
    done: boolean;
    /** The shell has ended, but something it started is still running. */
    leftovers: boolean;
    finished: Promise<void>;
};

// On globalThis so a dev reload does not lose track of running commands.
const state = globalThis as typeof globalThis & { __remoteHarnessTasks?: Map<string, Task> };

function allTasks(): Map<string, Task> {
    if (!state.__remoteHarnessTasks) {
        state.__remoteHarnessTasks = new Map();
        stopTasksOnShutdown();
    }
    return state.__remoteHarnessTasks;
}

function collect(task: Task, text: string) {
    if (text === "") return;
    const before = task.output;
    task.total += text.length;

    if (task.head.length < HEAD_CHARS) task.head += text.slice(0, HEAD_CHARS - task.head.length);

    if (task.spill) {
        task.spill.stream.write(text);
    } else if (task.total > MAX_OUTPUT_CHARS) {
        try {
            task.spill = createSpill(task.id);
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
    if (task.pidBuffer === null) return collect(task, text);

    task.pidBuffer += text;
    const match = task.pidBuffer.match(new RegExp(`^${PID_MARKER}(\\d+)\\r?\\n`));
    if (match) {
        task.msysPid = match[1];
        const rest = task.pidBuffer.slice(match[0].length);
        task.pidBuffer = null;
        record(task);
        return collect(task, rest);
    }
    // Not (yet) the marker: give up waiting once it can't be one.
    if (task.pidBuffer.length > 64 || !PID_MARKER.startsWith(task.pidBuffer.slice(0, PID_MARKER.length))) {
        const buffered = task.pidBuffer;
        task.pidBuffer = null;
        collect(task, buffered);
    }
}

/** Security software refuses to start some command lines. The model must hear that, not work around it. */
export function explainStartError(error: NodeJS.ErrnoException): Error {
    if (error.code !== "EPERM" && error.code !== "EACCES") return error;
    return new Error(
        `The system refused to start this command (${error.code}). Security software such as Microsoft Defender may have blocked it. Do not reword it, split it or move it into a script file to get it through. Stop, tell the user what you were trying to run, and let them decide.`,
        { cause: error },
    );
}

function spawnShell(root: string, script: string): ChildProcess {
    try {
        return spawn(resolveBash(), ["-c", script], {
            cwd: root,
            env: commandEnv(),
            stdio: ["ignore", "pipe", "pipe"],
            detached: process.platform !== "win32",
            windowsHide: true,
        });
    } catch (error) {
        throw explainStartError(error as NodeJS.ErrnoException);
    }
}

export function startTask(root: string, command: string): Task {
    const windows = process.platform === "win32";
    // Git Bash on Windows loses parent/child links between processes, so a plain process-tree kill misses
    // some children. The shell reports its own pid so we can kill its process group from inside MSYS.
    const script = windows ? `echo "${PID_MARKER}$$"\n${command}` : command;

    const child = spawnShell(root, script);

    const task: Task = {
        id: randomUUID().slice(0, 8),
        command,
        startedAt: Date.now(),
        child,
        head: "",
        output: "",
        total: 0,
        shown: 0,
        pidBuffer: windows ? "" : null,
        exitCode: null,
        killed: false,
        done: false,
        leftovers: false,
        finished: Promise.resolve(),
    };

    child.stdout?.on("data", (chunk: Buffer) => receiveStdout(task, chunk.toString("utf8")));
    child.stderr?.on("data", (chunk: Buffer) => collect(task, chunk.toString("utf8")));

    const timeLimit = setTimeout(() => void killTask(task), MAX_RUN_MS).unref();
    task.finished = new Promise<void>((resolve) => {
        const finish = async (code: number | null) => {
            if (task.done) return;
            task.exitCode = code;
            task.done = true;
            task.endedAt = Date.now();
            clearTimeout(timeLimit);
            task.spill?.stream.end();
            task.leftovers = await hasMembers(task);
            if (task.leftovers) {
                watchLeftovers(task);
                // The time limit covers what was left behind too.
                setTimeout(
                    () => task.leftovers && void killTask(task),
                    MAX_RUN_MS - (Date.now() - task.startedAt),
                ).unref();
            } else {
                retire(task);
            }
            resolve();
        };
        child.once("error", (error) => {
            collect(task, `\n${explainStartError(error).message}`);
            void finish(null);
        });
        child.once("close", (code) => void finish(code));
        // A daemon started by the command can keep the pipes open forever; don't wait for it.
        child.once("exit", (code) => {
            setTimeout(() => {
                child.stdout?.destroy();
                child.stderr?.destroy();
                void finish(code);
            }, EXIT_GRACE_MS).unref();
        });
    });
    // Elsewhere than Windows the group is known at once.
    record(task);
    allTasks().set(task.id, task);
    return task;
}

/** The command's process group, once known. */
function groupOf(task: Task): number | undefined {
    if (process.platform !== "win32") return task.child.pid;
    return task.msysPid === undefined ? undefined : Number(task.msysPid);
}

function record(task: Task) {
    const group = groupOf(task);
    if (group === undefined) return;
    saveRecord({
        id: task.id,
        command: task.command,
        startedAt: new Date(task.startedAt).toISOString(),
        serverPid: process.pid,
        group,
    });
}

/** Nothing of the command runs any more: drop its record, and later the task itself. */
function retire(task: Task) {
    task.leftovers = false;
    removeRecord(task.id);
    setTimeout(() => allTasks().delete(task.id), FINISHED_TASK_TTL_MS).unref();
}

/** Whether processes the command started outlive its shell. If it cannot be checked, assume none do. */
async function hasMembers(task: Task): Promise<boolean> {
    const group = groupOf(task);
    if (group === undefined) return false;
    return processGroups().then(
        (groups) => groups.has(group),
        () => false,
    );
}

/** Watches processes left behind until they are gone. */
function watchLeftovers(task: Task) {
    setTimeout(async () => {
        if (!task.leftovers) return;
        if (await hasMembers(task)) watchLeftovers(task);
        else retire(task);
    }, LEFTOVER_CHECK_MS).unref();
}

export async function killTask(task: Task) {
    task.killed = true;
    const group = groupOf(task);
    if (group !== undefined) await killGroup(group);
    // In case the shell never reported its group.
    if (!task.done && process.platform === "win32" && task.child.pid !== undefined) {
        const args = ["/pid", String(task.child.pid), "/T", "/F"];
        await new Promise((resolve) => execFile("taskkill", args, { windowsHide: true }, resolve));
    }
    if (task.leftovers && !(await hasMembers(task))) retire(task);
}

/** Commands outlive the request that started them, so without this they would also outlive the server. */
function stopTasksOnShutdown() {
    const stopAll = () => {
        const running = [...allTasks().values()].filter((task) => !task.done || task.leftovers);
        killGroupsSync(running.map(groupOf).filter((group) => group !== undefined));
        for (const task of running) {
            if (!task.done && process.platform === "win32") {
                spawnSync("taskkill", ["/pid", String(task.child.pid), "/T", "/F"], {
                    stdio: "ignore",
                    windowsHide: true,
                    timeout: 5000,
                });
            }
            task.done = true;
            task.leftovers = false;
            removeRecord(task.id);
        }
    };
    process.once("exit", stopAll);
    for (const [signal, code] of [
        ["SIGINT", 130],
        ["SIGTERM", 143],
        ["SIGHUP", 129],
    ] as const) {
        process.once(signal, () => {
            stopAll();
            // Listening turned off the default exit. If nobody else handles the signal, exit ourselves.
            if (process.listenerCount(signal) === 0) process.exit(code);
        });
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

/** All output so far. Marks it as shown, so bash_output continues from here. */
export function presentAll(task: Task): string {
    task.shown = task.total;
    if (task.total <= MAX_OUTPUT_CHARS) return task.output;
    const tail = task.output.slice(-TAIL_CHARS);
    return startAndEnd(task.head, tail, task.total - task.head.length - tail.length, savedNote(task));
}

export function takeFresh(task: Task): string {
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

export function getTask(id: string): Task {
    const task = allTasks().get(id);
    if (!task) throw new Error(`No such task: ${id}. Use list_tasks to see the current ones.`);
    return task;
}

/** Newest first. */
export const listTasks = (): Task[] => [...allTasks().values()].reverse();

export const elapsedSeconds = (task: Task) => Math.round(((task.endedAt ?? Date.now()) - task.startedAt) / 1000);

export function describeStatus(task: Task): string {
    const seconds = elapsedSeconds(task);
    if (!task.done) return `still running after ${seconds}s`;
    if (task.leftovers) return `exited with code ${task.exitCode} after ${seconds}s, but left processes running`;
    return task.killed ? `stopped after ${seconds}s` : `exited with code ${task.exitCode} after ${seconds}s`;
}

export function lastLine(task: Task): string {
    return task.output.slice(-2000).trimEnd().split(/\r?\n/).at(-1)?.slice(-200) ?? "";
}

/** Resolves when the command ends, the time is up or the client goes away, whichever is first. */
export async function waitForTask(task: Task, ms: number, signal: AbortSignal) {
    if (task.done || signal.aborted || ms <= 0) return;
    let stop = () => {};
    const stopped = new Promise<void>((resolve) => (stop = resolve));
    const timer = setTimeout(stop, ms);
    signal.addEventListener("abort", stop, { once: true });
    await Promise.race([task.finished, stopped]);
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
}
