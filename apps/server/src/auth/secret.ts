import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { configDir, ensureDataDir } from "@remote-harness/core/data-dir";

export function authSecret() {
    ensureDataDir();
    const file = path.join(configDir(), "service.json");
    if (!existsSync(file)) {
        const service = { authSecret: randomBytes(32).toString("base64url") };
        writeFileSync(file, JSON.stringify(service, null, 4), { flag: "wx", mode: 0o600 });
    }
    const json: unknown = JSON.parse(readFileSync(file, "utf8"));
    return z.object({ authSecret: z.string().min(32) }).parse(json).authSecret;
}
