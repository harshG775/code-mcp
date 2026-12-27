import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { tasksDir } from "#/packages/data-dir";
import { manualKillCommand, processGroups } from "./process-groups";

// One file per command with processes still running, so they can be found after a server dies without stopping them.

const recordSchema = z.object({
    id: z.string(),
    command: z.string(),
    startedAt: z.string(),
    serverPid: z.number(),
    /** Process group of the command: the shell's pid, on Windows its pid inside MSYS. */
    group: z.number(),
});
export type TaskRecord = z.infer<typeof recordSchema>;

const recordFile = (id: string) => path.join(tasksDir(), `${id}.json`);

/** Synchronous, so the record exists as soon as the process does. Failing to write it must not fail the command. */
export function saveRecord(record: TaskRecord) {
    try {
        mkdirSync(tasksDir(), { recursive: true });
        writeFileSync(recordFile(record.id), JSON.stringify(record, null, 4));
    } catch {
        // No disk space or permissions.
    }
}

export function removeRecord(id: string) {
    try {
        rmSync(recordFile(id), { force: true });
    } catch {
        // The next start finds nothing running and removes it.
    }
}

function readRecords(): TaskRecord[] {
    let names: string[] = [];
    try {
        names = readdirSync(tasksDir()).filter((name) => name.endsWith(".json"));
    } catch {
        return [];
    }
    return names.flatMap((name) => {
        try {
            return [recordSchema.parse(JSON.parse(readFileSync(path.join(tasksDir(), name), "utf8")))];
        } catch {
            return [];
        }
    });
}

function isAlive(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

/**
 * Describes the commands an earlier server left running, with how to stop each. They are only reported:
 * process ids get reused, so killing one unasked could hit an unrelated program.
 */
export async function describeLeftovers(): Promise<string | null> {
    const orphaned = readRecords().filter((record) => record.serverPid !== process.pid && !isAlive(record.serverPid));
    if (orphaned.length === 0) return null;
    const groups = await processGroups();

    const lines = orphaned.flatMap((record) => {
        const members = groups.get(record.group);
        if (!members) {
            removeRecord(record.id);
            return [];
        }
        return [
            `  ${record.id} (started ${record.startedAt}): ${record.command.replace(/\s+/g, " ").slice(0, 200)}`,
            `    stop it with: ${manualKillCommand(record.group, members)}`,
        ];
    });
    if (lines.length === 0) return null;
    return [
        "[tasks] An earlier server left commands running. Check them before stopping them, as process ids get reused.",
        ...lines,
    ].join("\n");
}
