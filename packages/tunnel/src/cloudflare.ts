import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import path from "node:path";
import { dataDir } from "@remote-harness/core/data-dir";
import { install } from "cloudflared";
import type { TunnelProvider } from "./index";

async function findCloudflared() {
    if (spawnSync("cloudflared", ["--version"]).status === 0) return "cloudflared";
    const file = path.join(dataDir(), "bin", process.platform === "win32" ? "cloudflared.exe" : "cloudflared");
    if (!existsSync(file)) process.stdout.write("\nDownloading cloudflared...\n");
    await install(file, { checkInterval: 30 * 24 * 60 * 60 * 1000 });
    return file;
}

export const cloudflare: TunnelProvider = async (_port, serverUrl) => {
    const token = process.env.TUNNEL_TOKEN;
    delete process.env.TUNNEL_TOKEN;
    if (!serverUrl) throw new Error('The cloudflare tunnel needs "serverUrl" in the settings');
    if (!token) throw new Error("The cloudflare tunnel needs TUNNEL_TOKEN in the environment");

    const child = spawn(await findCloudflared(), ["tunnel", "--no-autoupdate", "--loglevel", "warn", "run"], {
        env: { ...process.env, TUNNEL_TOKEN: token },
        stdio: ["ignore", "inherit", "inherit"],
    });
    await once(child, "spawn");

    const closed = new Promise<void>((resolve) => {
        child.once("close", (code) => {
            if (code) process.stderr.write(`cloudflared stopped with code ${code}\n`);
            resolve();
        });
    });

    const stop = () => void child.kill();
    process.once("exit", stop);
    for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
        process.once(signal, () => {
            stop();
            if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
        });
    }

    return {
        url: serverUrl,
        close: async () => {
            stop();
            await closed;
        },
    };
};
