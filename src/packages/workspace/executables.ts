import { accessSync, constants } from "node:fs";
import path from "node:path";

const cache = new Map<string, string>();

/**
 * Absolute path of a program found on PATH. Spawning by bare name makes Windows look in the working
 * directory first, so a workspace could shadow `bash` or `git` with its own executable.
 */
export function resolveExecutable(name: string): string {
    const cached = cache.get(name);
    if (cached) return cached;

    const extensions = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];
    for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
        if (!path.isAbsolute(dir)) continue;
        for (const ext of extensions) {
            const candidate = path.join(dir, name + ext);
            try {
                accessSync(candidate, constants.X_OK);
                cache.set(name, candidate);
                return candidate;
            } catch {
                // Not here; try the next directory.
            }
        }
    }
    return name;
}
