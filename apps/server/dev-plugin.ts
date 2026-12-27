import { fileURLToPath } from "node:url";
import { getRequestListener } from "@hono/node-server";
import { normalizePath, type Plugin } from "vite-plus";

const source = (file: string) => normalizePath(fileURLToPath(new URL(`./src/${file}`, import.meta.url)));
const SERVER_PATHS = /^\/(mcp|api)([/?]|$)/;

/**
 * `pnpm dev`: the server runs inside the web app's Vite server, so there is one process, port and terminal. Its source is
 * loaded through Vite, and a change applies to the next request without a restart.
 */
export function apiServer(): Plugin {
    return {
        name: "remote-harness:server",
        apply: "serve",
        configureServer(server) {
            let started: Promise<void> | undefined;
            const startOnce = () =>
                (started ??= server.ssrLoadModule(source("start.ts")).then(
                    (module) => {
                        // Before any request is answered, so that --mode applies from the first one.
                        module.useViteMode(server.config.mode);
                        module.start();
                    },
                    (error: Error) => {
                        started = undefined;
                        throw error;
                    },
                ));
            const report = (error: Error) => {
                server.ssrFixStacktrace(error);
                server.config.logger.error(error.stack ?? error.message);
            };

            const handle = getRequestListener(async (request) => {
                try {
                    await startOnce();
                    const { app } = await server.ssrLoadModule(source("app.ts"));
                    return await app.fetch(request);
                } catch (error) {
                    report(error as Error);
                    return new Response("The server failed. See the terminal.", { status: 500 });
                }
            });
            server.middlewares.use((req, res, next) => {
                if (SERVER_PATHS.test(req.url ?? "")) void handle(req, res);
                else next();
            });

            server.httpServer?.once("listening", () => {
                // A restart closes the old server's shortcuts, which pauses the keyboard.
                process.stdin.resume();
                void startOnce().catch(report);
            });
            // Only for the list shown by h + enter: the key itself is read by the server, also without a TTY.
            server.bindCLIShortcuts({
                customShortcuts: [{ key: "m", description: "change the AI permission mode", action: () => {} }],
            });
        },
    };
}
