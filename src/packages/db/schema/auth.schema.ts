import { int, mysqlTable, varchar } from "drizzle-orm/mysql-core";

export const usersTable = mysqlTable("users_table", {
    id: int().primaryKey().autoincrement(),
    email: varchar({ length: 255 }).notNull().unique(),
});
