import { env } from "#/env";
import { drizzle } from "drizzle-orm/mysql2";
import { relations } from "./relations";

export const db = drizzle(env.DB_FILE_NAME, { relations: relations });
