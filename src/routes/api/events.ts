import { createFileRoute } from "@tanstack/react-router";
import { auth } from "#/packages/auth/auth";
import { subscribe } from "#/packages/workspace/events";
import { listPendingApprovals } from "#/packages/workspace/approvals";

const HEARTBEAT_MS = 15_000;

/** Live updates for the signed-in owner: tool calls as they happen, and commands waiting for approval. */
export const Route = createFileRoute("/api/events")({
    server: {
        handlers: {
            GET: async ({ request }) => {
                const session = await auth.api.getSession({ headers: request.headers });
                if (!session) return new Response("Unauthorized", { status: 401 });
                const userId = session.user.id;

                const encoder = new TextEncoder();
                let stop = () => {};

                const stream = new ReadableStream({
                    start(controller) {
                        const send = (chunk: string) => {
                            try {
                                controller.enqueue(encoder.encode(chunk));
                            } catch {
                                stop();
                            }
                        };

                        // Sent on every (re)connect, so a browser that missed events catches up.
                        send(
                            `event: approvals\ndata: ${JSON.stringify({ type: "approvals", pending: listPendingApprovals(userId) })}\n\n`,
                        );
                        const unsubscribe = subscribe(userId, (event) =>
                            send(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`),
                        );
                        // Keeps proxies from closing a quiet connection, and tells the page the stream gets through.
                        const heartbeat = setInterval(() => send("event: ping\ndata: {}\n\n"), HEARTBEAT_MS);

                        stop = () => {
                            clearInterval(heartbeat);
                            unsubscribe();
                            try {
                                controller.close();
                            } catch {
                                // Already closed.
                            }
                        };
                        request.signal.addEventListener("abort", stop, { once: true });
                    },
                    cancel() {
                        stop();
                    },
                });

                return new Response(stream, {
                    headers: {
                        "Content-Type": "text/event-stream",
                        "Cache-Control": "no-cache, no-transform",
                        Connection: "keep-alive",
                        "X-Accel-Buffering": "no",
                    },
                });
            },
        },
    },
});
