import type { McpServer } from "@modelcontextprotocol/server";
import type { AccessLevel } from "#/packages/db/schema";
import { registerReadTool, registerWriteTools } from "./fs-tools";
import { registerSearchTools } from "./search-tools";
import { registerShellTools } from "./shell-tools";
import type { WorkspaceContext } from "./workspace";

/** Registers only the tools the connected app was granted: reading, then writing, then the shell. */
export function registerWorkspaceTools(server: McpServer, context: WorkspaceContext, level: AccessLevel = "full") {
    if (level === "none") return;
    registerReadTool(server, context);
    registerSearchTools(server, context);
    if (level === "read") return;
    registerWriteTools(server, context);
    if (level === "write") return;
    registerShellTools(server, context);
}
