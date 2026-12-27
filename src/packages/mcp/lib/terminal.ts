import { createInterface } from "node:readline";
import { type Mode, permissionsFor, readUserConfig } from "./user-config";
import { workspaceRoot } from "./workspace";

// The keyboard of whoever runs the server: approvals, and keys that work like Vite's shortcuts. The AI cannot type here.
// This file is also loaded by vite.config.ts, so it uses no app aliases.

/** "unavailable": the server has nobody to ask, e.g. it was started without a terminal. */
export type Answer = "yes" | "no" | "unavailable";
export type AskOptions = { signal?: AbortSignal; timeoutMs?: number };
export type Terminal = {
    ask: (question: string, options?: AskOptions) => Promise<Answer>;
    /** The mode chosen with --mode or the m key. It overrides the settings until the server stops. */
    mode: () => Promise<Mode | undefined>;
};

// bypassPermissions is left out: it is only turned on on purpose, with --mode or the settings.
const KEY_MODES: Mode[] = ["manual", "acceptEdits", "plan"];
export const nextMode = (mode: Mode): Mode => KEY_MODES[(KEY_MODES.indexOf(mode) + 1) % KEY_MODES.length];

export const KEY_HINT = "press m + enter to change the AI permission mode";

type State = { mode?: Mode; ask?: Terminal["ask"] };
// Kept on globalThis: the startup plugin and the routes may load this file separately, and stdin needs one reader.
const globals = globalThis as { remoteHarnessTerminal?: State };
const state = (globals.remoteHarnessTerminal ??= {});

/** Sets the mode given at start, unless a key has already chosen one. */
export function setStartMode(mode: Mode) {
    state.mode ??= mode;
}

function changeMode() {
    try {
        state.mode = nextMode(state.mode ?? permissionsFor(readUserConfig(), workspaceRoot()).defaultMode);
        process.stdout.write(`Permission mode: ${state.mode} (until the server stops)\n`);
    } catch (error) {
        process.stdout.write(`${(error as Error).message}\n`);
    }
}

function readKeyboard(): Terminal["ask"] {
    let waiting: ((line: string) => void) | undefined;
    let closed = false;
    let last: Promise<unknown> = Promise.resolve();

    // terminal: false leaves the console in line mode, so Ctrl+C still stops the server.
    const input = createInterface({ input: process.stdin, terminal: false });
    input.on("line", (line) => {
        const typed = line.trim().toLowerCase();
        if (typed === "m") {
            changeMode();
            if (waiting) process.stdout.write("Allow? [y/N] ");
            return;
        }
        // Other input, such as Vite's shortcuts, is not an answer. Nothing typed while no question is open counts.
        if (["", "y", "yes", "n", "no"].includes(typed)) waiting?.(typed);
    });
    input.on("close", () => {
        closed = true;
        waiting?.("");
    });
    // Waiting for input must not keep a stopping server alive.
    (process.stdin as { unref?: () => void }).unref?.();

    const ask: Terminal["ask"] = (question, { signal, timeoutMs } = {}) =>
        new Promise((resolve) => {
            if (closed) return resolve("unavailable");
            if (signal?.aborted) return resolve("no");
            process.stdout.write(`\n${question}\nAllow? [y/N] `);

            const finish = (typed: string) => {
                clearTimeout(timer);
                signal?.removeEventListener("abort", cancel);
                waiting = undefined;
                if (closed) return resolve("unavailable");
                resolve(typed === "y" || typed === "yes" ? "yes" : "no");
            };
            const cancel = () => {
                process.stdout.write("\n(no longer waiting: counted as no)\n");
                finish("");
            };
            const timer = timeoutMs === undefined ? undefined : setTimeout(cancel, timeoutMs);
            signal?.addEventListener("abort", cancel, { once: true });
            waiting = finish;
        });

    // One question at a time.
    return (question, options) => {
        const answer = last.then(() => ask(question, options));
        last = answer;
        return answer;
    };
}

/** Starts reading the keyboard, so that keys work before the first question. */
export function openTerminal() {
    return (state.ask ??= readKeyboard());
}

/** For the thread that owns the keyboard. Others use terminal-channel.ts. */
export const localTerminal: Terminal = {
    ask: (question, options) => openTerminal()(question, options),
    mode: async () => state.mode,
};
