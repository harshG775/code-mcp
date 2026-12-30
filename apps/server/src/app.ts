import {
    createMcpHandler,
    hostHeaderValidationResponse,
    localhostAllowedHostnames,
    localhostAllowedOrigins,
    originValidationResponse,
} from "@modelcontextprotocol/server";
import { describePermissions } from "@remote-harness/core/mcp/lib/permissions";
import { workspaceRoot } from "@remote-harness/core/mcp/lib/workspace";
import { createMcpServer } from "@remote-harness/core/mcp/server";
import { Hono } from "hono";

export const mcp = createMcpHandler(createMcpServer);
export const status = async () => ({ workspace: workspaceRoot(), permissions: await describePermissions() });

// Nothing here has a login, so only this computer's own pages and programs may call. The Host check stops a website
// that points its own name at this computer.
const local = new Hono({ strict: false }).use(async (c, next) => {
    const refused =
        hostHeaderValidationResponse(c.req.raw, localhostAllowedHostnames()) ??
        originValidationResponse(c.req.raw, localhostAllowedOrigins());
    if (refused) return refused;
    await next();
});

export const app = local
    .all("/mcp", (c) => mcp.fetch(c.req.raw))
    .get("/api/status", async (c) => c.json(await status()));

/** The web app gets its typed client from this. */
export type AppType = typeof app;
