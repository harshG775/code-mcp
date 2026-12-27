// First, because the imports below create files in the current folder.
import "#/packages/start-arguments";
import { isMainThread } from "node:worker_threads";
import { definePlugin } from "nitro";
import { authSecret } from "#/packages/auth/secret";
import { DEFAULT_HOST } from "#/packages/constants";
import "#/packages/db";
import { confirmTrust } from "#/packages/mcp/lib/permissions";
import { describeLeftovers } from "#/packages/mcp/lib/task-records";
import { KEY_HINT, openTerminal } from "#/packages/mcp/lib/terminal";
import { sweepTempFiles } from "#/packages/mcp/lib/text-file";

// The built server would listen on every network interface, and /mcp has no login: keep it to this computer. The Host
// header check does not do that, because any machine can send "localhost". Setting HOST overrides this.
process.env.HOST ??= DEFAULT_HOST;

// Importing db creates the database, so the data folders exist as soon as the server starts.
export default definePlugin(() => {
    authSecret();
    process.stdout.write(`Workspace: ${process.cwd()}\n`);
    // Under vp dev the main thread has the keyboard: see mcp/dev-terminal.ts.
    if (isMainThread) {
        openTerminal();
        process.stdout.write(`${KEY_HINT}\n`);
    }
    void confirmTrust().catch((error: Error) => process.stdout.write(`\n${error.message}\n`));
    void sweepTempFiles().catch(() => undefined);
    void describeLeftovers()
        // Not console.log: dev tooling can forward console output to browsers, and commands can hold secrets.
        .then((report) => report && process.stdout.write(`\n${report}\n\n`))
        .catch(() => undefined);
});
