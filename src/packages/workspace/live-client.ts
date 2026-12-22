import type { LiveEvent } from "./events";

type Handler = (event: LiveEvent) => void;

// One shared connection for the whole page, however many components listen.
let source: EventSource | null = null;
const handlers = new Set<Handler>();
const openHandlers = new Set<() => void>();
let lastBeat = 0;

/** The server pings every 15 s. Quiet for longer means a proxy (such as a quick tunnel) is holding the stream back. */
const STALE_MS = 40_000;

export const isLiveHealthy = () => source?.readyState === EventSource.OPEN && Date.now() - lastBeat < STALE_MS;

function connect() {
    const next = new EventSource("/api/events");
    next.addEventListener("ping", () => {
        lastBeat = Date.now();
    });
    for (const type of ["tool_call", "approvals"] as const) {
        next.addEventListener(type, (message) => {
            lastBeat = Date.now();
            const event = JSON.parse((message as MessageEvent<string>).data) as LiveEvent;
            for (const handler of handlers) handler(event);
        });
    }
    next.addEventListener("open", () => {
        lastBeat = Date.now();
        for (const handler of openHandlers) handler();
    });
    source = next;
}

/**
 * Listens to live events. `onOpen` runs each time the connection (re)opens, which is the moment to
 * reload anything that may have changed while it was down. The browser reconnects by itself.
 */
export function subscribeLive(handler: Handler, onOpen?: () => void): () => void {
    handlers.add(handler);
    if (onOpen) openHandlers.add(onOpen);
    if (!source) connect();

    return () => {
        handlers.delete(handler);
        if (onOpen) openHandlers.delete(onOpen);
        if (handlers.size === 0) {
            source?.close();
            source = null;
        }
    };
}

/**
 * Runs `refresh` every `ms` while the live stream is not delivering, so the page still updates behind
 * proxies that buffer server-sent events. Does nothing while the stream is healthy or the tab is hidden.
 */
export function pollWhileNotLive(refresh: () => void, ms: number): () => void {
    const timer = setInterval(() => {
        if (document.visibilityState === "visible" && !isLiveHealthy()) refresh();
    }, ms);
    return () => clearInterval(timer);
}
