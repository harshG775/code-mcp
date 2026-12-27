import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { APP_NAME } from "#/packages/constants";
import { dbUrl, ensureDataDir } from "#/packages/data-dir";
import { relations } from "./relations";

// Bundled because the app can run from any folder.
const migrations = import.meta.glob<string>("/drizzle/*/migration.sql", {
    query: "?raw",
    import: "default",
    eager: true,
});

ensureDataDir();

export const db = drizzle(dbUrl(), { relations: relations });

// The migrator only reads from disk.
const temp = mkdtempSync(join(tmpdir(), `${APP_NAME}-`));
for (const [path, sql] of Object.entries(migrations)) {
    const target = join(temp, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, sql);
}
await migrate(db, { migrationsFolder: join(temp, "drizzle") });
rmSync(temp, { recursive: true });
