import { McpServer } from "@modelcontextprotocol/server";
import { workspaceRoot } from "./lib/workspace";
import { registerTools } from "./tools";

export function createMcpServer(): McpServer {
    const server = new McpServer(
        { name: "code-mcp-poc-server-gui", version: "1.0.0" },
        {
            instructions: `Tools operate on the workspace folder ${workspaceRoot()}. Call get_project_context first in a new conversation.`,
        },
    );
    registerTools(server);
    return server;
}
