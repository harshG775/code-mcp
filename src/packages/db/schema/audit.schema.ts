import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth.schema";
import { timestamp } from "./columns";

export const TOOL_CALL_STATUSES = ["running", "ok", "error", "denied"] as const;
export type ToolCallStatus = (typeof TOOL_CALL_STATUSES)[number];

/** One row per tool call made by a connected app. Holds a short summary only, never file contents or output. */
export const toolCall = sqliteTable(
    "tool_call",
    {
        id: text("id").primaryKey(),
        userId: text("user_id")
            .notNull()
            .references(() => user.id, { onDelete: "cascade" }),
        /** Not a foreign key: the history outlives a deleted workspace, so the name is copied too. */
        workspaceId: text("workspace_id"),
        workspaceName: text("workspace_name"),
        clientId: text("client_id").notNull(),
        clientName: text("client_name").notNull(),
        tool: text("tool").notNull(),
        target: text("target").notNull(),
        status: text("status", { enum: TOOL_CALL_STATUSES }).notNull(),
        error: text("error"),
        startedAt: timestamp("started_at").notNull(),
        durationMs: integer("duration_ms"),
    },
    (t) => [
        index("tool_call_user_started_idx").on(t.userId, t.startedAt),
        index("tool_call_workspace_started_idx").on(t.userId, t.workspaceId, t.startedAt),
    ],
);
