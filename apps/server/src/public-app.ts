import { serveStatic } from "@hono/node-server/serve-static";
import { requireMcpAuth } from "@better-auth/mcp";
import { localhostAllowedOrigins, originValidationResponse } from "@modelcontextprotocol/server";
import { Hono } from "hono";
import { except } from "hono/combine";
import { mcp, status } from "./app";
import { createAuth } from "./auth/auth";
import { requireCode } from "./auth/code-login";
import { oauthRoutes } from "./auth/oauth";

const WITHOUT_CODE = ["/mcp", "/.well-known/*", "/api/auth/*", "/sign-in", "/consent"];

export async function createPublicApp(appUrl: string, web: string) {
    const auth = createAuth(appUrl);
    await auth.$context;
    const protectedMcp = requireMcpAuth(auth, (request) => mcp.fetch(request), { resource: `${appUrl}/mcp` });
    const allowedOrigins = [new URL(appUrl).hostname, ...localhostAllowedOrigins()];

    return new Hono()
        .use(except(WITHOUT_CODE, requireCode))
        .route("/", oauthRoutes(auth))
        .all("/mcp", (c) => originValidationResponse(c.req.raw, allowedOrigins) ?? protectedMcp(c.req.raw))
        .get("/api/status", async (c) => c.json(await status()))
        .use("*", serveStatic({ root: web }))
        .get("*", serveStatic({ root: web, path: "index.html" }));
}
