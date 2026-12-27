import { readdir } from "node:fs/promises";
import path from "node:path";
import { runGit } from "./git";

const SKIPPED_DIRS = new Set(["node_modules", ".git", ".codemcp"]);

/** Every file under `cwd`, for folders git does not list: outside a repo, or ignored and asked for by name. */
async function walk(cwd: string, prefix = ""): Promise<string[]> {
    const entries = await readdir(path.join(cwd, prefix), { withFileTypes: true }).catch(() => []);
    const nested = await Promise.all(
        entries.map(async (entry) => {
            const rel = prefix + entry.name;
            if (!entry.isDirectory()) return [rel];
            return SKIPPED_DIRS.has(entry.name) ? [] : walk(cwd, `${rel}/`);
        }),
    );
    return nested.flat();
}

/** Node's matcher ignores names starting with a dot, so give those dots another character on both sides. */
const showDots = (text: string) => text.replace(/(^|[/{,(|])\./g, "$1\u0001");

export function matchesGlob(rel: string, pattern: string): boolean {
    return path.posix.matchesGlob(showDots(rel), showDots(pattern.replace(/^\.\//, "")));
}

/** Files under `cwd`, matching `pattern` if given. Inside a git repo, files ignored by .gitignore are left out. */
export async function listFiles(cwd: string, pattern?: string): Promise<string[]> {
    const tracked = await runGit(cwd, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]).then(
        (out) => out.split("\0").filter(Boolean),
        () => [],
    );
    const files = tracked.length > 0 ? tracked : await walk(cwd);
    return files
        .filter((rel) => !rel.split("/").some((part) => SKIPPED_DIRS.has(part)))
        .filter((rel) => pattern === undefined || matchesGlob(rel, pattern))
        .map((rel) => path.resolve(cwd, rel));
}
