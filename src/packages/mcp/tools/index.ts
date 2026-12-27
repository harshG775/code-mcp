import type { McpServer } from "@modelcontextprotocol/server";
import { recordCall } from "../lib/call-log";
import { registerDeleteFile } from "./files/delete-file";
import { registerEditFile } from "./files/edit-file";
import { registerListDir } from "./files/list-dir";
import { registerMoveFile } from "./files/move-file";
import { registerReadFile } from "./files/read-file";
import { registerRestoreFile } from "./files/restore-file";
import { registerWriteFile } from "./files/write-file";
import { registerGitDiff } from "./git/git-diff";
import { registerGitStatus } from "./git/git-status";
import { registerGetProjectContext } from "./project/get-project-context";
import { registerTodoWrite } from "./project/todo-write";
import { registerGlob } from "./search/glob";
import { registerGrep } from "./search/grep";
import { registerBash } from "./shell/bash";
import { registerBashOutput } from "./shell/bash-output";
import { registerKillTask } from "./shell/kill-task";
import { registerListTasks } from "./shell/list-tasks";

const tools = [
    registerGetProjectContext,
    registerTodoWrite,
    registerListDir,
    registerReadFile,
    registerWriteFile,
    registerEditFile,
    registerDeleteFile,
    registerMoveFile,
    registerRestoreFile,
    registerGlob,
    registerGrep,
    registerGitStatus,
    registerGitDiff,
    registerBash,
    registerBashOutput,
    registerListTasks,
    registerKillTask,
];

type Handler = (...args: unknown[]) => Promise<{ content: { type: string; text?: string }[]; isError?: boolean }>;

/** Every tool registered through this has its calls recorded. */
function recorded(server: McpServer): McpServer {
    const register = server.registerTool.bind(server) as (name: string, config: object, handler: Handler) => unknown;
    const registerTool = (name: string, config: object, handler: Handler) =>
        register(name, config, (...args) =>
            // With arguments the handler gets (args, context), and without them only the context.
            recordCall(name, args.length > 1 ? args[0] : {}, () => handler(...args)),
        );
    return { registerTool } as unknown as McpServer;
}

export function registerTools(server: McpServer) {
    const target = recorded(server);
    for (const register of tools) register(target);
}
