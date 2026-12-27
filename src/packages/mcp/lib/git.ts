import { execFile } from "node:child_process";
import path from "node:path";
import { resolveExecutable } from "./executables";
import { isSecretPath } from "./protected-paths";
import { isServerFile } from "./workspace";

const TIMEOUT_MS = 30_000;

/** Runs a read-only git command. Repo config can name programs for git to run; turn off the ones we would trigger. */
export function runGit(cwd: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
        execFile(
            resolveExecutable("git"),
            ["-c", "core.fsmonitor=false", "-c", "core.quotePath=false", "--no-optional-locks", "--no-pager", ...args],
            { cwd, maxBuffer: 256 * 1024 * 1024, timeout: TIMEOUT_MS, windowsHide: true },
            (error, stdout, stderr) => (error ? reject(new Error(stderr.trim() || error.message)) : resolve(stdout)),
        );
    });
}

export function gitStatus(cwd: string): Promise<string> {
    return runGit(cwd, ["-c", "color.status=false", "status", "--short", "--branch", "--", "."]);
}

/** A diff limited to `cwd`, leaving out files the file tools would refuse to read. */
export async function gitDiff(
    cwd: string,
    { file = ".", staged = false, ref }: { file?: string; staged?: boolean; ref?: string },
): Promise<string> {
    const flags = ["diff", "--relative", "--no-ext-diff", "--no-textconv", "--no-color"];
    if (staged) flags.push("--cached");
    const revision = ref ? [ref] : [];
    const only = file === "." ? "." : `:(literal)${file}`;

    const names = await runGit(cwd, [...flags, "--no-renames", "--name-only", "-z", ...revision, "--", only]);
    const changed = names.split("\0").filter(Boolean);
    const secret = await Promise.all(
        changed.map(async (name) => isSecretPath(name) || (await isServerFile(path.join(cwd, name)))),
    );
    const hidden = changed.filter((_, index) => secret[index]);
    const diff = await runGit(cwd, [
        ...flags,
        ...revision,
        "--",
        only,
        ...hidden.map((name) => `:(exclude,literal)${name}`),
    ]);
    return hidden.length > 0 ? `${diff}\n(changes in secret files not shown: ${hidden.join(", ")})` : diff;
}
