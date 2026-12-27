import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { APP_NAME } from "./constants";

// In the user's home folder, not in any project: settings in ~/.config/remote-harness, data in ~/.local/share/remote-harness.
// This file is also loaded by vite.config.ts, so it uses no app aliases.

export const configDir = () => path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config"), APP_NAME);
export const dataDir = () => path.join(process.env.XDG_DATA_HOME || path.join(homedir(), ".local", "share"), APP_NAME);

/** What belongs to the current workspace, apart from other projects', so that none sees another's files or commands. */
function projectDir() {
    const folder = process.cwd();
    // One project for every spelling, as Windows and macOS do not tell upper and lower case apart.
    const key = process.platform === "win32" || process.platform === "darwin" ? folder.toLowerCase() : folder;
    const hash = createHash("sha256").update(key).digest("hex").slice(0, 12);
    return path.join(dataDir(), "projects", `${path.basename(folder)}-${hash}`);
}

export const snapshotDir = () => path.join(projectDir(), "snapshots");
export const tasksDir = () => path.join(projectDir(), "tasks");
export const toolCallsFile = () => path.join(projectDir(), "tool-calls.jsonl");
/** Files being written, before they are swapped into place. */
export const tempDir = () => path.join(dataDir(), "tmp");
export const dbUrl = () => `file:${path.join(dataDir(), `${APP_NAME}.db`).replaceAll("\\", "/")}`;

export function ensureDataDir() {
    for (const dir of [configDir(), path.join(dataDir(), "log"), snapshotDir(), tasksDir(), tempDir()]) {
        mkdirSync(dir, { recursive: true });
    }
}
