import { McpServer } from "@modelcontextprotocol/server";
import { APP_DESCRIPTION, APP_NAME, APP_TITLE, APP_VERSION } from "../constants";
import { serverInstructions } from "./instructions";
import { skills } from "./skills";
import { registerTools } from "./tools";

export function createMcpServer(): McpServer {
    const server = new McpServer(
        { name: APP_NAME, title: APP_TITLE, description: APP_DESCRIPTION, version: APP_VERSION },
        { instructions: serverInstructions(), extensions: [skills] },
    );
    registerTools(server);
    return server;
}
