import { env } from "#/env";
import { drizzle } from "drizzle-orm/libsql";
import { relations } from "./relations";

export const db = drizzle(env.DB_FILE_NAME, { relations: relations });
