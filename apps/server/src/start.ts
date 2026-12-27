import { confirmTrust } from "@remote-harness/core/mcp/lib/permissions";
import { describeLeftovers } from "@remote-harness/core/mcp/lib/task-records";
import { KEY_HINT, openTerminal, setStartMode } from "@remote-harness/core/mcp/lib/terminal";
import { sweepTempFiles } from "@remote-harness/core/mcp/lib/text-file";
import { MODES } from "@remote-harness/core/mcp/lib/user-config";
import "@remote-harness/db";
import { authSecret } from "./auth/secret";

/** For `pnpm dev --mode <m>`. Vite's own mode, when none is given, is "development". */
export function useViteMode(viteMode: string) {
    const mode = MODES.find((name) => name === viteMode);
    if (mode) setStartMode(mode);
    else if (viteMode !== "development") {
        process.stdout.write(`--mode ${viteMode} is not a permission mode: ${MODES.join(", ")}\n`);
    }
}

/** What the server does once it listens: the built one, and `pnpm dev`. */
export function start() {
    authSecret();
    process.stdout.write(`Workspace: ${process.cwd()}\n${KEY_HINT}\n`);
    openTerminal();
    void confirmTrust().catch((error: Error) => process.stdout.write(`\n${error.message}\n`));
    void sweepTempFiles().catch(() => undefined);
    void describeLeftovers()
        // Not console.log: tooling can forward console output elsewhere, and commands can hold secrets.
        .then((report) => report && process.stdout.write(`\n${report}\n\n`))
        .catch(() => undefined);
}
