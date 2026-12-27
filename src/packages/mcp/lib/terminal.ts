import { createInterface } from "node:readline";

/** "unavailable": the server has nobody to ask, e.g. it was started without a terminal. */
export type Answer = "yes" | "no" | "unavailable";
export type Asker = (question: string, options?: { signal?: AbortSignal; timeoutMs?: number }) => Promise<Answer>;

function openTerminal(): Asker {
    let waiting: ((line: string) => void) | undefined;
    let closed = false;
    let last: Promise<unknown> = Promise.resolve();

    // terminal: false leaves the console in line mode, so Ctrl+C still stops the server.
    const input = createInterface({ input: process.stdin, terminal: false });
    // A line typed while nothing is asked is dropped, so that it cannot approve a later request.
    input.on("line", (line) => waiting?.(line));
    input.on("close", () => {
        closed = true;
        waiting?.("");
    });
    // Waiting for input must not keep a stopping server alive.
    (process.stdin as { unref?: () => void }).unref?.();

    const ask: Asker = (question, { signal, timeoutMs } = {}) =>
        new Promise((resolve) => {
            if (closed) return resolve("unavailable");
            if (signal?.aborted) return resolve("no");
            process.stdout.write(`\n${question}\nAllow? [y/N] `);

            const finish = (line: string) => {
                clearTimeout(timer);
                signal?.removeEventListener("abort", cancel);
                waiting = undefined;
                if (closed) return resolve("unavailable");
                resolve(/^\s*y(es)?\s*$/i.test(line) ? "yes" : "no");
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

// Kept on globalThis: the startup plugin and the routes may load this file separately, and stdin needs one reader.
const shared = globalThis as { codemcpAsker?: Asker };

export const askInTerminal: Asker = (question, options) => (shared.codemcpAsker ??= openTerminal())(question, options);
