import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";

const ROOT = ".codemcp";
export const CONFIG_DIR = `${ROOT}/.config/codemcp`;
const DATA_DIR = `${ROOT}/.local/share/codemcp`;
export const SNAPSHOT_DIR = `${DATA_DIR}/snapshots`;
export const TASKS_DIR = `${DATA_DIR}/tasks`;
/** Files being written, before they are swapped into place. */
export const TEMP_DIR = `${DATA_DIR}/tmp`;
export const DB_URL = `file:${DATA_DIR}/codemcp.db`;

const settingsSchema = z.strictObject({ serverUrl: z.url().optional() });

export function ensureDataDir() {
    mkdirSync(CONFIG_DIR, { recursive: true });
    mkdirSync(`${DATA_DIR}/log`, { recursive: true });
    mkdirSync(SNAPSHOT_DIR, { recursive: true });
    mkdirSync(TASKS_DIR, { recursive: true });
    mkdirSync(TEMP_DIR, { recursive: true });
    createIfMissing(`${ROOT}/.gitignore`, "*\n");
    createIfMissing(`${CONFIG_DIR}/codemcp.json`, "{}\n");
}

export function readSettings() {
    ensureDataDir();
    const json: unknown = JSON.parse(readFileSync(`${CONFIG_DIR}/codemcp.json`, "utf8"));
    return settingsSchema.parse(json);
}

function createIfMissing(file: string, content: string) {
    if (!existsSync(file)) writeFileSync(file, content);
}
