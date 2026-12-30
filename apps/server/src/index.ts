// First: it moves to the workspace folder, or runs `purge` and stops, before anything uses the current folder.
import { withTunnel } from "./start-arguments";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { DEFAULT_HOST } from "@remote-harness/core/constants";
import { app } from "./app";
import { openPublicAccess } from "./public";
import { start } from "./start";

// The built web app. This file is built to apps/server/dist, next to apps/web/dist.
const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../web/dist");
app.use("*", serveStatic({ root: web }));
app.get("*", serveStatic({ root: web, path: "index.html" }));

// /mcp has no login: listen to this computer only. The Host header check does not do that, because any machine can send
// "localhost". Setting HOST overrides this.
const hostname = process.env.HOST || DEFAULT_HOST;
const port = Number(process.env.PORT) || 3000;
const publicPort = Number(process.env.PUBLIC_PORT) || 3001;

const server = serve({ fetch: app.fetch, hostname, port }, () => {
    process.stdout.write(`Listening on http://${hostname}:${port}\n`);
    start();
    if (!withTunnel) return;
    void openPublicAccess(publicPort, web)
        .then(({ mcpUrl, loginUrl }) => process.stdout.write(`\nMCP: ${mcpUrl}\nLogin: ${loginUrl}\n`))
        .catch((error: Error) => process.stdout.write(`\nTunnel failed: ${error.message}\n`));
});
server.on("error", (error) => {
    process.stderr.write(`Cannot listen on ${hostname}:${port}: ${error.message}\n`);
    process.exit(1);
});
