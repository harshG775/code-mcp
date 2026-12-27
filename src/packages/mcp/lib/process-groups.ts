import { execFile, execFileSync } from "node:child_process";
import { resolveBash } from "./executables";

// Every command runs as its own process group, which also holds whatever it leaves running behind.
// On Windows the group lives inside Git Bash (MSYS), so only its `ps` and `kill` can see it.

const windows = process.platform === "win32";
const PS_TIMEOUT_MS = 5000;
const options = { timeout: PS_TIMEOUT_MS, windowsHide: true } as const;

const psCommand = (): [string, string[]] =>
    windows ? [resolveBash(), ["-c", "ps -e"]] : ["ps", ["-A", "-o", "pid=,pgid="]];

/** Group id to the operating system's process ids of its members. */
function parse(output: string): Map<number, number[]> {
    const groups = new Map<number, number[]>();
    for (const line of output.split("\n")) {
        // MSYS marks some rows with a status letter. Its columns are PID PPID PGID WINPID.
        const columns = line
            .replace(/^[A-Z]?\s+/, "")
            .trim()
            .split(/\s+/);
        const group = Number(columns[windows ? 2 : 1]);
        const pid = Number(columns[windows ? 3 : 0]);
        if (!Number.isInteger(group) || !Number.isInteger(pid)) continue;
        groups.set(group, [...(groups.get(group) ?? []), pid]);
    }
    return groups;
}

export function processGroups(): Promise<Map<number, number[]>> {
    const [command, args] = psCommand();
    return new Promise((resolve, reject) => {
        execFile(command, args, options, (error, stdout) => (error ? reject(error) : resolve(parse(stdout))));
    });
}

function killCommands(group: number, members: number[]): [string, string[]][] {
    if (!windows) return [];
    // taskkill /T also reaches children of native programs, which MSYS does not list.
    return [
        ...members.map((pid): [string, string[]] => ["taskkill", ["/pid", String(pid), "/T", "/F"]]),
        [resolveBash(), ["-c", `kill -9 -- -${group}`]],
    ];
}

function signalGroup(group: number) {
    try {
        process.kill(-group, "SIGKILL");
    } catch {
        // Already gone.
    }
}

export async function killGroup(group: number) {
    if (!windows) return signalGroup(group);
    const members = (await processGroups().catch(() => undefined))?.get(group) ?? [];
    for (const [command, args] of killCommands(group, members)) {
        await new Promise((resolve) => execFile(command, args, options, resolve));
    }
}

/** For shutdown, where nothing may wait for a callback. */
export function killGroupsSync(groups: number[]) {
    if (!windows) return groups.forEach(signalGroup);
    let listed = new Map<number, number[]>();
    try {
        const [command, args] = psCommand();
        listed = parse(execFileSync(command, args, { ...options, encoding: "utf8" }));
    } catch {
        // Kill by group anyway.
    }
    for (const group of groups) {
        for (const [command, args] of killCommands(group, listed.get(group) ?? [])) {
            try {
                execFileSync(command, args, { ...options, stdio: "ignore" });
            } catch {
                // Already gone.
            }
        }
    }
}

/** A command the user can paste into cmd, PowerShell or Git Bash, which would mangle a bare `/T`. */
export function manualKillCommand(group: number, members: number[]): string {
    return windows
        ? `powershell -Command "taskkill /T /F ${members.map((pid) => `/PID ${pid}`).join(" ")}"`
        : `kill -9 -- -${group}`;
}
