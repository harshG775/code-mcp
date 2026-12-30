import { EventEmitter } from "node:events";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { cloudflare } from "./cloudflare";

const { spawn, spawnSync, install } = vi.hoisted(() => ({ spawn: vi.fn(), spawnSync: vi.fn(), install: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn, spawnSync }));
vi.mock("cloudflared", () => ({ install }));

afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
});

function fakeChild() {
    const child = Object.assign(new EventEmitter(), { kill: () => child.emit("close", 0) });
    spawn.mockImplementation(() => {
        queueMicrotask(() => child.emit("spawn"));
        return child;
    });
}

describe("cloudflare tunnel", () => {
    it("asks for what it is missing", async () => {
        vi.stubEnv("TUNNEL_TOKEN", "secret");
        await expect(cloudflare(3001)).rejects.toThrow("serverUrl");
        vi.stubEnv("TUNNEL_TOKEN", "");
        await expect(cloudflare(3001, "https://mcp.example.com")).rejects.toThrow("TUNNEL_TOKEN");
    });

    it("gives the token to cloudflared only", async () => {
        vi.stubEnv("TUNNEL_TOKEN", "secret");
        fakeChild();
        spawnSync.mockReturnValue({ status: 0 });

        const tunnel = await cloudflare(3001, "https://mcp.example.com");

        expect(tunnel.url).toBe("https://mcp.example.com");
        expect(process.env.TUNNEL_TOKEN).toBeUndefined();
        const [, args, options] = spawn.mock.calls[0];
        expect(options.env.TUNNEL_TOKEN).toBe("secret");
        expect(args).not.toContain("secret");
        expect(install).not.toHaveBeenCalled();
        await tunnel.close();
    });

    it("downloads cloudflared when it is not installed", async () => {
        vi.stubEnv("TUNNEL_TOKEN", "secret");
        fakeChild();
        spawnSync.mockReturnValue({ status: null });

        const tunnel = await cloudflare(3001, "https://mcp.example.com");

        const [file] = install.mock.calls[0];
        expect(spawn.mock.calls[0][0]).toBe(file);
        await tunnel.close();
    });
});
