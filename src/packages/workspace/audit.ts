import { randomUUID } from "node:crypto";
import { and, desc, eq, lt } from "drizzle-orm";
import type { McpServer } from "@modelcontextprotocol/server";
import { db } from "#/packages/db";
import { toolCall, type ToolCallStatus } from "#/packages/db/schema";
import { publish, type ToolCallEvent } from "./events";
import { getActiveWorkspace } from "./selection";

const RETENTION_MS = 30 * 24 * 60 * 60_000;
const PRUNE_EVERY_MS = 60 * 60_000;
/** A call still "running" after this long is left over from a server restart. */
const STALE_RUNNING_MS = 15 * 60_000;
const MAX_TARGET_CHARS = 500;
const MAX_ERROR_CHARS = 300;

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);
const state = globalThis as typeof globalThis & { __lastAuditPrune?: number };

/** A short description of what a call is about. File contents and output are deliberately left out. */
export function describeCall(tool: string, args: Record<string, unknown>): string {
    const str = (key: string) => (typeof args[key] === "string" ? (args[key] as string) : "");
    switch (tool) {
        case "read_file":
        case "edit_file":
            return str("file_path");
        case "write_file":
            return `${str("file_path")} (${str("content").length} characters)`;
        case "glob":
            return [str("pattern"), str("path")].filter(Boolean).join(" in ");
        case "grep":
            return [str("pattern"), str("glob") && `in ${str("glob")}`].filter(Boolean).join(" ");
        case "bash":
            return str("command");
        default:
            return str("task_id");
    }
}

function toEvent(row: typeof toolCall.$inferSelect): ToolCallEvent {
    return {
        id: row.id,
        workspaceId: row.workspaceId,
        workspaceName: row.workspaceName,
        clientName: row.clientName,
        tool: row.tool,
        target: row.target,
        status: row.status,
        error: row.error,
        startedAt: row.startedAt.getTime(),
        durationMs: row.durationMs,
    };
}

async function pruneOccasionally() {
    const now = Date.now();
    if (now - (state.__lastAuditPrune ?? 0) < PRUNE_EVERY_MS) return;
    state.__lastAuditPrune = now;
    await db.delete(toolCall).where(lt(toolCall.startedAt, new Date(now - RETENTION_MS)));
    await db
        .update(toolCall)
        .set({ status: "error", error: "Interrupted (server restarted)" })
        .where(and(eq(toolCall.status, "running"), lt(toolCall.startedAt, new Date(now - STALE_RUNNING_MS))));
}

export async function listToolCalls(
    userId: string,
    workspaceId: string | null,
    limit = 1000,
): Promise<ToolCallEvent[]> {
    await pruneOccasionally();
    const rows = await db
        .select()
        .from(toolCall)
        .where(
            workspaceId
                ? and(eq(toolCall.userId, userId), eq(toolCall.workspaceId, workspaceId))
                : eq(toolCall.userId, userId),
        )
        .orderBy(desc(toolCall.startedAt))
        .limit(limit);
    return rows.map(toEvent);
}

type Caller = { userId: string; clientId: string; clientName: string };
type ToolResult = { isError?: boolean; content?: unknown };

function statusOf(result: ToolResult): { status: ToolCallStatus; error: string | null } {
    if (!result.isError) return { status: "ok", error: null };
    const first = Array.isArray(result.content) ? (result.content[0] as { text?: string } | undefined) : undefined;
    const message = first?.text ?? "Failed";
    return {
        status: message.startsWith("The user denied") ? "denied" : "error",
        error: clip(message, MAX_ERROR_CHARS),
    };
}

/** Records one tool call (and publishes it live) around the real handler. Recording never breaks a call. */
async function record(
    caller: Caller,
    tool: string,
    args: Record<string, unknown>,
    handler: () => Promise<ToolResult> | ToolResult,
): Promise<ToolResult> {
    const startedAt = new Date();
    const id = randomUUID();
    let recorded = false;

    try {
        const workspace = await getActiveWorkspace(caller.userId);
        const [row] = await db
            .insert(toolCall)
            .values({
                id,
                userId: caller.userId,
                workspaceId: workspace?.id ?? null,
                workspaceName: workspace?.name ?? null,
                clientId: caller.clientId,
                clientName: caller.clientName,
                tool,
                target: clip(describeCall(tool, args), MAX_TARGET_CHARS),
                status: "running",
                startedAt,
            })
            .returning();
        recorded = true;
        publish(caller.userId, { type: "tool_call", call: toEvent(row) });
    } catch {
        // Logging is best-effort: the tool call itself must still run.
    }

    let result: ToolResult;
    try {
        result = await handler();
    } catch (error) {
        result = {
            isError: true,
            content: [{ type: "text", text: error instanceof Error ? error.message : String(error) }],
        };
    }

    if (recorded) {
        try {
            const { status, error } = statusOf(result);
            const [updated] = await db
                .update(toolCall)
                .set({ status, error, durationMs: Date.now() - startedAt.getTime() })
                .where(eq(toolCall.id, id))
                .returning();
            if (updated) publish(caller.userId, { type: "tool_call", call: toEvent(updated) });
        } catch {
            // Best-effort, as above.
        }
        void pruneOccasionally().catch(() => undefined);
    }
    return result;
}

type Handler = (args: Record<string, unknown>, ctx: unknown) => Promise<ToolResult> | ToolResult;

/** Wraps a server so every tool registered on it is recorded in the activity log. */
export function auditedServer(server: McpServer, caller: Caller): McpServer {
    return new Proxy(server, {
        get(target, prop) {
            const value = Reflect.get(target, prop, target) as unknown;
            if (prop !== "registerTool") return typeof value === "function" ? value.bind(target) : value;

            return (name: string, config: unknown, handler: Handler) =>
                (target.registerTool as (...a: unknown[]) => unknown)(
                    name,
                    config,
                    (args: Record<string, unknown>, ctx: unknown) =>
                        record(caller, name, args ?? {}, () => handler(args, ctx)),
                );
        },
    });
}
