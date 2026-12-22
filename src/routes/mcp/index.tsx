import { requireMcpAuth } from "@better-auth/mcp";
import { McpServer, WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { createFileRoute } from "@tanstack/react-router";

import { auth, MCP_RESOURCE } from "#/packages/auth/auth";
import type { AccessLevel } from "#/packages/db/schema";
import { db } from "#/packages/db";
import { oauthClient } from "#/packages/db/schema";
import { registerWorkspaceTools } from "#/packages/workspace";
import { auditedServer } from "#/packages/workspace/audit";
import { getGrantLevel } from "#/packages/workspace/grants";
import { getActiveWorkspace } from "#/packages/workspace/selection";
import { eq } from "drizzle-orm";

type Caller = { userId: string; clientId: string; clientName: string };

function createMcpServer(caller: Caller, level: AccessLevel, signal: AbortSignal): McpServer {
    const { userId } = caller;
    const server = new McpServer(
        { name: "code-mcp", version: "1.0.0" },
        {
            instructions:
                "Tools operate on the user's active workspace folder, which they can switch in the web UI at any time.",
        },
    );

    registerWorkspaceTools(
        auditedServer(server, caller),
        {
            userId,
            signal,
            getRoot: async () => {
                const workspace = await getActiveWorkspace(userId);
                if (!workspace) {
                    throw new Error("No active workspace. Ask the user to open one in the web UI (Workspaces page).");
                }
                return workspace.path;
            },
        },
        level,
    );

    return server;
}

const handleMcpRequest = requireMcpAuth(
    auth,
    async (request, claims) => {
        if (!claims.sub) throw new Error("access token missing sub claim");

        const clientId = typeof claims.azp === "string" ? claims.azp : "";
        const level = await getGrantLevel(claims.sub, clientId);
        const [client] = await db
            .select({ name: oauthClient.name })
            .from(oauthClient)
            .where(eq(oauthClient.clientId, clientId));
        if (level === "none") {
            return Response.json(
                { jsonrpc: "2.0", error: { code: -32001, message: "Access for this app was revoked." }, id: null },
                { status: 403 },
            );
        }

        const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
        await createMcpServer(
            { userId: claims.sub, clientId, clientName: client?.name ?? clientId },
            level,
            request.signal,
        ).connect(transport);
        return transport.handleRequest(request);
    },
    { resource: MCP_RESOURCE },
);

export const Route = createFileRoute("/mcp/")({
    server: {
        handlers: {
            POST: ({ request }) => handleMcpRequest(request),
        },
    },
});
