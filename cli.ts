#!/usr/bin/env node
// The command line of the built server, run from any folder: /path/to/this/project/cli.ts [folder | purge]
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const server = new URL("apps/server/dist/index.mjs", import.meta.url);

if (!existsSync(server)) {
    const project = fileURLToPath(new URL(".", import.meta.url));
    process.stderr.write(`Not built yet. Run "pnpm build" in ${project}\n`);
    process.exit(1);
}

await import(server.href);
