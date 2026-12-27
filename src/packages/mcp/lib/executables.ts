import { accessSync, constants, existsSync } from "node:fs";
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

/**
 * On Windows, `bash` on PATH is often the WSL launcher (System32 or WindowsApps), which cannot run our commands
 * in the workspace. Git for Windows ships the bash we need, next to the git that is on PATH.
 */
export function resolveBash(): string {
    const found = resolveExecutable("bash");
    if (process.platform !== "win32") return found;
    if (path.isAbsolute(found) && !/[\\/](system32|windowsapps)[\\/]/i.test(found)) return found;

    const gitDir = path.dirname(resolveExecutable("git"));
    // git.exe is in <Git>/cmd, <Git>/bin or <Git>/mingw64/bin.
    for (const up of ["..", "../.."]) {
        const candidate = path.resolve(gitDir, up, "bin", "bash.exe");
        if (existsSync(candidate)) return candidate;
    }
    throw new Error("Git Bash was not found. Install Git for Windows, or put its bash.exe first on PATH.");
}
