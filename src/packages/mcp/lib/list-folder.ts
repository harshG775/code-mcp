import { readdir, stat } from "node:fs/promises";
import path from "node:path";

/** Entries of one folder, folders first, one per line. */
export async function listFolder(abs: string, limit: number): Promise<string> {
    const entries = await readdir(abs, { withFileTypes: true });
    if (entries.length === 0) return "(folder is empty)";
    entries.sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));

    const lines = await Promise.all(
        entries.slice(0, limit).map(async (entry) => {
            if (entry.isDirectory()) return `${entry.name}/`;
            if (entry.isSymbolicLink()) return `${entry.name} (link)`;
            const info = await stat(path.join(abs, entry.name)).catch(() => null);
            return info ? `${entry.name} (${info.size} bytes)` : entry.name;
        }),
    );
    const more = entries.length - lines.length;
    return more > 0 ? `${lines.join("\n")}\n\n(${more} more not shown; use glob to narrow it down)` : lines.join("\n");
}
