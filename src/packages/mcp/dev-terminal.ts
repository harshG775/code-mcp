import type { Plugin } from "vite-plus";
import { KEY_HINT, localTerminal, openTerminal, setStartMode } from "./lib/terminal";
import { serveTerminal } from "./lib/terminal-channel";
import { MODES } from "./lib/user-config";

/** Gives `vp dev` the permission prompts and keys of the built server, and takes the mode from `--mode`. */
export function permissionTerminal(): Plugin {
    return {
        name: "remote-harness:terminal",
        apply: "serve",
        configureServer(server) {
            const mode = MODES.find((name) => name === server.config.mode);
            if (mode) setStartMode(mode);
            else if (server.config.mode !== "development") {
                server.config.logger.warn(`--mode ${server.config.mode} is not a permission mode: ${MODES.join(", ")}`);
            }
            openTerminal();
            serveTerminal(localTerminal);
            // A restart closes the old server's shortcuts, which pauses the keyboard.
            server.httpServer?.once("listening", () => process.stdin.resume());

            // Only for the list shown by h + enter: the key itself is read by openTerminal, also without a TTY.
            server.bindCLIShortcuts({
                customShortcuts: [{ key: "m", description: "change the AI permission mode", action: () => {} }],
            });
            const printUrls = server.printUrls.bind(server);
            server.printUrls = () => {
                printUrls();
                server.config.logger.info(`  ➜  ${KEY_HINT}`);
            };
        },
    };
}
