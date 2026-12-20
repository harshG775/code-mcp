import { requireMcpAuth } from "@better-auth/mcp";
import { McpServer, WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { createFileRoute } from "@tanstack/react-router";

import { auth, MCP_RESOURCE } from "#/packages/auth/auth";

/** Builds a fresh MCP server for one authenticated user. Register tools here. */
function createMcpServer(_userId: string): McpServer {
    const server = new McpServer({ name: "code-mcp", version: "1.0.0" });

    // server.registerTool("name", { description, inputSchema }, async (args) => ({ content: [...] }));

    return server;
}

const handleMcpRequest = requireMcpAuth(
    auth,
    async (request, claims) => {
        if (!claims.sub) throw new Error("access token missing sub claim");

        const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
        await createMcpServer(claims.sub).connect(transport);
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
