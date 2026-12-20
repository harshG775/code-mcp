import type { McpServer } from "@modelcontextprotocol/server";
import { registerFsTools } from "./fs-tools";
import { registerSearchTools } from "./search-tools";
import { registerShellTools } from "./shell-tools";
import type { WorkspaceContext } from "./workspace";

export function registerWorkspaceTools(server: McpServer, context: WorkspaceContext) {
    registerFsTools(server, context);
    registerSearchTools(server, context);
    registerShellTools(server, context);
}
