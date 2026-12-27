import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";
import { isMainThread } from "node:worker_threads";
import { setStartMode } from "#/packages/mcp/lib/terminal";
import { MODES } from "#/packages/mcp/lib/user-config";

// `node .output/server/index.mjs [folder] [--mode <mode>]`. Importing this file moves to that folder, so import it before
// anything that depends on the current folder. Under `vp dev` the server is in a worker thread and the arguments are Vite's.

function fail(message: string): never {
    process.stderr.write(`${message}\n`);
    process.exit(1);
}

function parse() {
    try {
        return parseArgs({ options: { mode: { type: "string" } }, allowPositionals: true });
    } catch (error) {
        return fail((error as Error).message);
    }
}

if (isMainThread) {
    const { values, positionals } = parse();
    const [folder, ...extra] = positionals;

    if (values.mode !== undefined) {
        const mode = MODES.find((name) => name === values.mode);
        setStartMode(mode ?? fail(`Unknown mode: ${values.mode}. Use one of: ${MODES.join(", ")}`));
    }
    if (extra.length > 0) fail(`Too many arguments: ${extra.join(" ")}`);
    if (folder !== undefined) {
        try {
            process.chdir(realpathSync.native(folder));
        } catch {
            fail(`Cannot open the workspace folder: ${folder}`);
        }
    }
}
