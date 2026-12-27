import type { McpServer } from "@modelcontextprotocol/server";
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

export function registerTools(server: McpServer) {
    for (const register of tools) register(server);
}
