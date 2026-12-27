import { definePlugin } from "nitro";
import { authSecret } from "#/packages/auth/secret";
import "#/packages/db";
import { describeLeftovers } from "#/packages/mcp/lib/task-records";

// Importing db creates the database, so all of .codemcp/ exists as soon as the server starts.
export default definePlugin(() => {
    authSecret();
    void describeLeftovers()
        // Not console.log: dev tooling can forward console output to browsers, and commands can hold secrets.
        .then((report) => report && process.stdout.write(`\n${report}\n\n`))
        .catch(() => undefined);
});
