import { readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { dataDir } from "./data-dir";

// Synchronous, so that `pnpm start purge` is over before any part of the server starts.

export type WorkspaceData = { workspace: string; copies: number; calls: number; bytes: number };

function list(folder: string): string[] {
    try {
        return readdirSync(folder);
    } catch {
        return [];
    }
}

/** NaN, which is older than nothing, for a line that cannot be read. */
function madeAt(line: string): number {
    try {
        return Date.parse(JSON.parse(line).at);
    } catch {
        return Number.NaN;
    }
}

/**
 * The undo copies and recorded calls made before `before`, for each workspace, deleted if `remove` is set.
 * Records of running commands, settings and the database are never touched.
 */
export function purge(before: number, { remove = false } = {}): WorkspaceData[] {
    const projects = path.join(dataDir(), "projects");
    const found: WorkspaceData[] = [];
    for (const workspace of list(projects)) {
        const folder = path.join(projects, workspace);
        const entry = { workspace, copies: 0, calls: 0, bytes: 0 };

        for (const name of list(path.join(folder, "snapshots"))) {
            // Snapshot files are named after the time they were made. Their dates are those of the files copied.
            if (!(Number.parseInt(name, 10) < before)) continue;
            const file = path.join(folder, "snapshots", name);
            entry.bytes += statSync(file).size;
            if (name.endsWith(".json")) entry.copies++;
            if (remove) rmSync(file, { force: true });
        }

        const log = path.join(folder, "tool-calls.jsonl");
        const text = list(folder).includes("tool-calls.jsonl") ? readFileSync(log, "utf8") : "";
        const lines = text.split("\n").filter(Boolean);
        const kept = lines.filter((line) => !(madeAt(line) < before));
        if (kept.length < lines.length) {
            const rest = kept.map((line) => `${line}\n`).join("");
            entry.calls = lines.length - kept.length;
            entry.bytes += Buffer.byteLength(text) - Buffer.byteLength(rest);
            if (remove) {
                if (rest) writeFileSync(log, rest);
                else rmSync(log, { force: true });
            }
        }

        // Only folders left empty go. The server makes them again when it needs them.
        if (remove) {
            for (const empty of [path.join(folder, "snapshots"), path.join(folder, "tasks"), folder]) {
                try {
                    rmdirSync(empty);
                } catch {
                    // Not empty, or not there.
                }
            }
        }
        if (entry.bytes > 0) found.push(entry);
    }
    return found;
}
