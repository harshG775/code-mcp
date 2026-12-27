import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { APP_NAME } from "@remote-harness/core/constants";
import { dbUrl, ensureDataDir } from "@remote-harness/core/data-dir";
import { relations } from "./relations";

// Bundled because the app can run from any folder.
const migrations = import.meta.glob<string>("../drizzle/*/migration.sql", {
    query: "?raw",
    import: "default",
    eager: true,
});

ensureDataDir();

export const db = drizzle(dbUrl(), { relations: relations });

// The migrator only reads from disk.
const temp = mkdtempSync(join(tmpdir(), `${APP_NAME}-`));
for (const [path, sql] of Object.entries(migrations)) {
    // Each migration is a folder of its own name.
    const folder = join(temp, basename(dirname(path)));
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "migration.sql"), sql);
}
await migrate(db, { migrationsFolder: temp });
rmSync(temp, { recursive: true });
