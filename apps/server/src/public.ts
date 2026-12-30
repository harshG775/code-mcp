import { once } from "node:events";
import { serve } from "@hono/node-server";
import { readUserConfig } from "@remote-harness/core/mcp/lib/user-config";
import { providers } from "@remote-harness/tunnel";
import { Hono } from "hono";

export const publicApp = new Hono().all("*", (c) =>
    c.text("Public access needs a login, which is not built yet.", 503),
);

export async function openPublicAccess(port: number) {
    const { tunnel, serverUrl } = readUserConfig();
    if (!tunnel) return;
    await once(serve({ fetch: publicApp.fetch, hostname: "127.0.0.1", port }), "listening");
    return providers[tunnel](port, serverUrl);
}
