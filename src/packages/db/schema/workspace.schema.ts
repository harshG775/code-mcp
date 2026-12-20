import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth.schema";
import { boolean, now, timestamp } from "./columns";

export const workspace = sqliteTable(
    "workspace",
    {
        id: text("id")
            .primaryKey()
            .$defaultFn(() => crypto.randomUUID()),
        userId: text("user_id")
            .notNull()
            .references(() => user.id, { onDelete: "cascade" }),
        name: text("name").notNull(),
        path: text("path").notNull(),
        createdAt: timestamp("created_at").default(now).notNull(),
        updatedAt: timestamp("updated_at")
            .default(now)
            .$onUpdate(() => /* @__PURE__ */ new Date())
            .notNull(),
    },
    (table) => [index("workspace_userId_idx").on(table.userId)],
);

export const activeWorkspace = sqliteTable("active_workspace", {
    userId: text("user_id")
        .primaryKey()
        .references(() => user.id, { onDelete: "cascade" }),
    workspaceId: text("workspace_id")
        .notNull()
        .references(() => workspace.id, { onDelete: "cascade" }),
    updatedAt: timestamp("updated_at").default(now).notNull(),
});

export const userSetting = sqliteTable("user_setting", {
    userId: text("user_id")
        .primaryKey()
        .references(() => user.id, { onDelete: "cascade" }),
    requireBashApproval: boolean("require_bash_approval").default(true).notNull(),
});
