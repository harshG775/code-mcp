import { once } from "node:events";
import { serve } from "@hono/node-server";
import { readUserConfig } from "@remote-harness/core/mcp/lib/user-config";
import { providers } from "@remote-harness/tunnel";
import { loginCode } from "./auth/code-login";
import { createPublicApp } from "./public-app";

export async function openPublicAccess(port: number, web: string) {
    const { tunnel = "opentunnel", serverUrl } = readUserConfig();

    let app: Awaited<ReturnType<typeof createPublicApp>> | undefined;
    const server = serve({
        fetch: (request, env) => app?.fetch(request, env) ?? new Response("Starting", { status: 503 }),
        hostname: "127.0.0.1",
        port,
    });
    await once(server, "listening");

    const { url } = await providers[tunnel](port, serverUrl);
    const appUrl = new URL(url).origin;
    app = await createPublicApp(appUrl, web);
    return { mcpUrl: `${appUrl}/mcp`, loginUrl: `${appUrl}/?code=${loginCode}` };
}
