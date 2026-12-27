import { realpathSync } from "node:fs";

// `node .output/server/index.mjs [folder]` works in that folder instead of the current one. Importing this file moves
// there, so import it before anything that touches `.codemcp/`. Under `vp dev` the arguments are Vite's: ignored.
const folder = import.meta.env.DEV ? undefined : process.argv[2];

if (folder !== undefined) {
    try {
        process.chdir(realpathSync.native(folder));
    } catch {
        process.stderr.write(`Cannot open the workspace folder: ${folder}\n`);
        process.exit(1);
    }
}
