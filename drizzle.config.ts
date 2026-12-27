import { defineConfig } from "drizzle-kit";
import { dbUrl, ensureDataDir } from "./src/packages/data-dir";

ensureDataDir();

export default defineConfig({
    out: "./drizzle",
    schema: "./src/packages/db/schema/index.ts",
    dialect: "sqlite",
    dbCredentials: {
        url: dbUrl(),
    },
});
