import { index, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth.schema";
import { now, timestamp } from "./columns";

export const ACCESS_LEVELS = ["read", "write", "full", "none"] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const clientGrant = sqliteTable(
    "client_grant",
    {
        userId: text("user_id")
            .notNull()
            .references(() => user.id, { onDelete: "cascade" }),
        clientId: text("client_id").notNull(),
        level: text("level", { enum: ACCESS_LEVELS }).notNull(),
        updatedAt: timestamp("updated_at").default(now).notNull(),
    },
    (t) => [primaryKey({ columns: [t.userId, t.clientId] }), index("client_grant_userId_idx").on(t.userId)],
);
