import { mkdirSync } from "node:fs";
import { defineConfig } from "drizzle-kit";
import { dataDir, dbUrl } from "../core/src/data-dir";

mkdirSync(dataDir(), { recursive: true });

export default defineConfig({
    out: "./drizzle",
    schema: "./src/schema/index.ts",
    dialect: "sqlite",
    dbCredentials: {
        url: dbUrl(),
    },
});
