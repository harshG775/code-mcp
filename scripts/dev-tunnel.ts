// Starts a Cloudflare quick tunnel, then runs the dev server with SERVER_URL set to the tunnel URL.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { bin, install, Tunnel } from "cloudflared";

const port = process.env.PORT ?? "3000";

if (!existsSync(bin)) await install(bin);

const tunnel = Tunnel.quick(`http://localhost:${port}`);

const url = await new Promise<string>((resolve, reject) => {
    tunnel.once("url", resolve);
    tunnel.once("error", reject);
    tunnel.once("exit", (code) => reject(new Error(`cloudflared exited early (code ${code})`)));
});

console.log(`\nDashboard (use this):  http://localhost:${port}`);
console.log(`MCP tunnel (for AIs): ${url}/mcp\n`);

// process.env wins over .env files, so no file needs rewriting.
const dev = spawn("vp", ["dev", "--port", port], {
    stdio: "inherit",
    shell: true,
    env: { ...process.env, SERVER_URL: url },
});

const shutdown = () => {
    tunnel.stop();
    dev.kill();
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
dev.on("exit", (code) => {
    tunnel.stop();
    process.exit(code ?? 0);
});
