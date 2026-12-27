import { AsyncLocalStorage } from "node:async_hooks";
import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { toolCallsFile } from "../../data-dir";

/**
 * How permission was settled: allowed by the mode or a rule without asking; asked and approved, denied or not
 * answered; or blocked outright (untrusted folder, plan mode).
 */
export type Permission = "mode" | "rule" | "approved" | "denied" | "unanswered" | "blocked";

/** What a call finds out about itself on the way. */
type Note = { permission?: Permission; exitCode?: number | null };
const current = new AsyncLocalStorage<Note>();

export function noteCall(note: Note) {
    Object.assign(current.getStore() ?? {}, note);
}

// Not kept: file contents. The log says what was done, and is not a second copy of the project.
const HIDDEN: Record<string, string[]> = { write_file: ["content"], edit_file: ["old_string", "new_string"] };
const MAX_TEXT = 2000;

const REFUSALS: Permission[] = ["denied", "unanswered", "blocked"];

type Result = { content: { type: string; text?: string }[]; isError?: boolean };

/** One JSON line for each call. A log that cannot be written must not stop the work. */
async function append(tool: string, record: object) {
    const line = JSON.stringify(record, (key, value) => {
        if (typeof value !== "string") return value;
        if (HIDDEN[tool]?.includes(key)) return `(${value.length} characters)`;
        return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}...` : value;
    });
    try {
        await mkdir(path.dirname(toolCallsFile()), { recursive: true });
        await appendFile(toolCallsFile(), `${line}\n`, { mode: 0o600 });
    } catch (error) {
        process.stderr.write(`Could not record a tool call: ${(error as Error).message}\n`);
    }
}

/** Runs a tool call, and records it when it ends. Command output and file contents are left out. */
export async function recordCall<T extends Result>(tool: string, args: unknown, call: () => Promise<T>): Promise<T> {
    const at = new Date();
    const note: Note = {};
    const finish = (error: string | undefined) => {
        const { permission, exitCode } = note;
        const refused = permission !== undefined && REFUSALS.includes(permission);
        const failed = error !== undefined || (typeof exitCode === "number" && exitCode !== 0);
        const status = refused ? "refused" : failed ? "failed" : "ok";
        const ms = Date.now() - at.getTime();
        return append(tool, { at, tool, args, status, permission, error, exitCode, ms });
    };

    try {
        const result = await current.run(note, call);
        await finish(result.isError ? (result.content[0]?.text ?? "") : undefined);
        return result;
    } catch (error) {
        await finish(error instanceof Error ? error.message : String(error));
        throw error;
    }
}
