import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { runGit } from "./git";

const SKIPPED_DIRS = new Set(["node_modules", ".git", ".remote-harness"]);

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

function gitList(cwd: string, args: string[]): Promise<string[]> {
    return runGit(cwd, ["ls-files", "-z", ...args]).then(
        (out) => out.split("\0").filter(Boolean),
        () => [],
    );
}

/** What git lists under `cwd`, with nested repos and submodules opened up, as git only names their folder. */
async function gitFiles(cwd: string): Promise<string[]> {
    const [files, staged] = await Promise.all([
        gitList(cwd, ["--cached", "--others", "--exclude-standard"]),
        gitList(cwd, ["--stage"]),
    ]);
    // A submodule is listed as its folder, with mode 160000. An untracked nested repo ends in "/".
    const submodules = new Set(
        staged.filter((entry) => entry.startsWith("160000 ")).map((entry) => entry.slice(entry.indexOf("\t") + 1)),
    );
    const nested = await Promise.all(
        files.map(async (rel) => {
            const isRepo = rel.endsWith("/") || submodules.has(rel);
            if (!isRepo) return [rel];
            const folder = rel.replace(/\/$/, "");
            // Without its own .git, e.g. a submodule that was never checked out, git would list this repo again.
            if (!existsSync(path.join(cwd, folder, ".git"))) return [];
            return (await allFiles(path.join(cwd, folder))).map((file) => `${folder}/${file}`);
        }),
    );
    return nested.flat();
}

async function allFiles(cwd: string): Promise<string[]> {
    const listed = await gitFiles(cwd);
    return listed.length > 0 ? listed : walk(cwd);
}

/** Files under `cwd`, matching `pattern` if given. Inside a git repo, files ignored by .gitignore are left out. */
export async function listFiles(cwd: string, pattern?: string): Promise<string[]> {
    return (await allFiles(cwd))
        .filter((rel) => !rel.split("/").some((part) => SKIPPED_DIRS.has(part)))
        .filter((rel) => pattern === undefined || matchesGlob(rel, pattern))
        .map((rel) => path.resolve(cwd, rel));
}
