import { randomUUID } from "node:crypto";
import { BroadcastChannel } from "node:worker_threads";
import { APP_NAME } from "../../constants";
import type { Answer, Terminal } from "./terminal";
import type { Mode } from "./user-config";

// Under `vp dev` the server runs in a worker thread, which cannot read the keyboard. It asks the main thread instead.

const CHANNEL = `${APP_NAME}-terminal`;
const REPLY_MS = 5000;

type Message = { id: string } & (
    | { type: "ask"; question: string; timeoutMs?: number }
    | { type: "cancel" }
    | { type: "mode" }
    | { type: "received" }
    | { type: "answer"; answer: Answer }
    | { type: "modeIs"; mode?: Mode }
);

const read = (event: unknown) => (event as { data: Message }).data;

// Kept on globalThis: when Vite restarts it loads this file again, and two listeners would ask everything twice.
const globals = globalThis as { remoteHarnessStopServing?: () => void };

/** Answers the other threads from this one, in place of any earlier call. */
export function serveTerminal(terminal: Terminal): BroadcastChannel {
    globals.remoteHarnessStopServing?.();
    const channel = new BroadcastChannel(CHANNEL);
    const open = new Map<string, AbortController>();
    let stopped = false;
    // Posting on a closed channel throws, which would take the whole dev server down.
    const send = (message: Message) => {
        if (!stopped) channel.postMessage(message);
    };

    channel.onmessage = async (event) => {
        const message = read(event);
        const { id } = message;
        if (message.type === "cancel") open.get(id)?.abort();
        if (message.type === "mode") send({ id, type: "modeIs", mode: await terminal.mode() });
        if (message.type !== "ask") return;

        send({ id, type: "received" });
        const controller = new AbortController();
        open.set(id, controller);
        const { question, timeoutMs } = message;
        const answer = await terminal.ask(question, { signal: controller.signal, timeoutMs });
        open.delete(id);
        send({ id, type: "answer", answer });
    };
    channel.unref();
    globals.remoteHarnessStopServing = () => {
        // Whoever asked is gone: drop their questions, so that none is left waiting in front of the new ones.
        stopped = true;
        for (const controller of open.values()) controller.abort();
        channel.close();
    };
    return channel;
}

/** Sends a message and waits for its reply; undefined if no thread is listening. */
function request(message: Message, signal?: AbortSignal): Promise<Message | undefined> {
    return new Promise((resolve) => {
        const channel = new BroadcastChannel(CHANNEL);
        const cancel = () => channel.postMessage({ id: message.id, type: "cancel" } satisfies Message);
        const done = (reply?: Message) => {
            clearTimeout(timer);
            signal?.removeEventListener("abort", cancel);
            channel.close();
            resolve(reply);
        };
        const timer = setTimeout(done, REPLY_MS);
        channel.onmessage = (event) => {
            const reply = read(event);
            if (reply.id !== message.id) return;
            // A question was taken: the user may now need a while to answer it.
            if (reply.type === "received") clearTimeout(timer);
            else done(reply);
        };
        channel.postMessage(message);
        if (signal?.aborted) cancel();
        else signal?.addEventListener("abort", cancel, { once: true });
    });
}

export const remoteTerminal: Terminal = {
    ask: async (question, { signal, timeoutMs } = {}) => {
        const reply = await request({ id: randomUUID(), type: "ask", question, timeoutMs }, signal);
        return reply?.type === "answer" ? reply.answer : "unavailable";
    },
    mode: async () => {
        const reply = await request({ id: randomUUID(), type: "mode" });
        // Guessing could be looser than what the user chose.
        if (reply?.type !== "modeIs") throw new Error("Cannot read the permission mode from the server's terminal.");
        return reply.mode;
    },
};
