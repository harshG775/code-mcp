import { McpServer } from "@modelcontextprotocol/server";
import { serverInstructions } from "./instructions";
import { skills } from "./skills";
import { registerTools } from "./tools";

export function createMcpServer(): McpServer {
    const server = new McpServer(
        { name: "code-mcp-poc-server-gui", version: "1.0.0" },
        { instructions: serverInstructions(), extensions: [skills] },
    );
    registerTools(server);
    return server;
}
