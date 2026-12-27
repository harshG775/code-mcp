import path from "node:path";
import { isMainThread } from "node:worker_threads";
import { noteCall } from "./call-log";
import { localTerminal, type Terminal } from "./terminal";
import { remoteTerminal } from "./terminal-channel";
import {
    addTrustedFolder,
    type Mode,
    permissionsFor,
    readUserConfig,
    realPath,
    type UserConfig,
    userConfigFile,
} from "./user-config";
import { isInside, workspaceRoot } from "./workspace";

const APPROVAL_TIMEOUT_MS = 5 * 60_000;
const MAX_PREVIEW_LINES = 40;
const NO_WORKAROUND =
    "Do not retry, or try to get the same result another way; tell the user what you wanted to do and why.";

const terminal = isMainThread ? localTerminal : remoteTerminal;
let ask: Terminal["ask"] = terminal.ask;
/** For tests. */
export function setAsker(asker: Terminal["ask"]) {
    ask = asker;
}

const currentMode = async (config: UserConfig): Promise<Mode> =>
    (await terminal.mode()) ?? permissionsFor(config, workspaceRoot()).defaultMode;

/** A trusted folder covers the folders inside it. */
function isTrusted({ trustedFolders }: UserConfig, folder: string) {
    return trustedFolders.some((entry) => path.isAbsolute(entry) && isInside(realPath(entry), realPath(folder)));
}

// Anything that can chain, substitute or redirect: a rule for one command must not cover another one added to it.
const SHELL_SYNTAX = /[;&|<>()`$\r\n]/;

/** A rule is "Bash(command)", or "Bash(command *)" for that command with any arguments. */
export function isAllowed(command: string, rules: string[]): boolean {
    if (SHELL_SYNTAX.test(command)) return rules.includes(`Bash(${command})`);
    return rules.some((rule) => {
        const pattern = rule.slice("Bash(".length, -1);
        if (!pattern.endsWith(" *")) return command === pattern;
        return command === pattern.slice(0, -2) || command.startsWith(pattern.slice(0, -1));
    });
}

/** What is shown must be what runs: control and text-direction characters could hide part of it. */
const visible = (text: string) =>
    text
        .replace(/(?![\n\t])[\p{Cc}\p{Cf}\u2028\u2029]/gu, (c) => `\\u{${c.codePointAt(0)?.toString(16)}}`)
        .split("\n")
        .map((line) => `  | ${line}`)
        .join("\n");

/** The start of new file content, saying how much is left out. */
export function preview(text: string): string {
    const lines = text.split("\n");
    const more = lines.length - MAX_PREVIEW_LINES;
    return more > 0 ? `${lines.slice(0, MAX_PREVIEW_LINES).join("\n")}\n(${more} more lines not shown)` : text;
}

export async function describePermissions(): Promise<string> {
    const config = readUserConfig();
    if (!isTrusted(config, workspaceRoot())) return "read-only, because the user has not trusted this folder";
    return {
        manual: "manual: the user is asked before each file change and command",
        acceptEdits: "acceptEdits: file changes run, and the user is asked before each command",
        plan: "plan: read-only. Explore, then propose a plan",
        bypassPermissions: "bypassPermissions: nothing is asked",
    }[await currentMode(config)];
}

type Request = { signal?: AbortSignal } & ({ command: string } | { edit: string });

/** Call before anything that changes files or runs a command. Throws unless the settings or the user allow it. */
export async function requirePermission(request: Request): Promise<void> {
    const config = readUserConfig();
    if (!isTrusted(config, workspaceRoot())) {
        noteCall({ permission: "blocked" });
        throw new Error(
            `Refused: the user has not trusted this folder, so it is read-only. They can add it to trustedFolders in ${userConfigFile()}. ${NO_WORKAROUND}`,
        );
    }
    const mode = await currentMode(config);
    if (mode === "plan") {
        noteCall({ permission: "blocked" });
        throw new Error(`Refused: plan mode is read-only. ${NO_WORKAROUND}`);
    }
    if (mode === "bypassPermissions") return noteCall({ permission: "mode" });

    const { allow } = permissionsFor(config, workspaceRoot());
    const isCommand = "command" in request;
    if (isCommand && isAllowed(request.command, allow)) return noteCall({ permission: "rule" });
    if (!isCommand && mode === "acceptEdits") return noteCall({ permission: "mode" });

    const question = isCommand
        ? `The AI wants to run:\n${visible(request.command)}`
        : `The AI wants to change files:\n${visible(request.edit)}`;
    const answer = await ask(question, { signal: request.signal, timeoutMs: APPROVAL_TIMEOUT_MS });
    noteCall({ permission: ({ yes: "approved", no: "denied", unavailable: "unanswered" } as const)[answer] });
    if (answer === "yes") return;
    throw new Error(
        answer === "no"
            ? `The user did not approve this, so nothing was done. ${NO_WORKAROUND}`
            : `Nothing was done: this needs the user's approval, and the server cannot read an answer from its terminal. The user can start it in a terminal, or change the settings in ${userConfigFile()}. ${NO_WORKAROUND}`,
    );
}

/** At start-up: an unknown folder stays read-only until the user trusts it. */
export async function confirmTrust(): Promise<void> {
    const folder = workspaceRoot();
    const config = readUserConfig();
    if (!isTrusted(config, folder)) {
        const answer = await ask(
            `Trust this folder? The AI may then change files and run commands in it, as your permission mode allows.\n${visible(folder)}`,
        );
        if (answer !== "yes") {
            const retry = answer === "no" ? ", or restart and answer y" : "";
            process.stdout.write(
                `Read-only: folder not trusted. Add it to trustedFolders in ${userConfigFile()}${retry}.\n`,
            );
            return;
        }
        addTrustedFolder(folder);
    }
    const { project } = permissionsFor(config, folder);
    const rules = project ? `, project rules: ${project}` : "";
    process.stdout.write(`Permission mode: ${await currentMode(config)} (settings: ${userConfigFile()}${rules})\n`);
}
