import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";
import { isMainThread } from "node:worker_threads";
import { setStartMode } from "#/packages/mcp/lib/terminal";
import { MODES } from "#/packages/mcp/lib/user-config";
import { purgeCommand } from "#/packages/purge-command";

// The arguments of the built server, which cli.ts in the project root also runs. Importing this file moves to that folder, so import it before
// anything that depends on the current folder. Under `vp dev` the server is in a worker thread and the arguments are Vite's.

const USAGE = `cli.ts [folder]             let an AI app work in a folder (default: this one)
cli.ts [folder] --mode <m>  ${MODES.join(", ")}
cli.ts purge [days | '*']   delete old undo copies and tool call records
`;

function fail(message: string): never {
    process.stderr.write(`${message}\n`);
    process.exit(1);
}

function parse() {
    try {
        const options = { mode: { type: "string" }, help: { type: "boolean", short: "h" } } as const;
        return parseArgs({ options, allowPositionals: true });
    } catch (error) {
        return fail((error as Error).message);
    }
}

if (isMainThread) {
    const { values, positionals } = parse();
    const [folder, ...extra] = positionals;
    if (values.help) {
        process.stdout.write(USAGE);
        process.exit(0);
    }
    // A folder of that name is given as ./purge.
    if (folder === "purge") process.exit(purgeCommand(extra));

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
