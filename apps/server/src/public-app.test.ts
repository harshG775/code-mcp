import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";

const url = "https://mcp.example.com";
const code = "test-code-0123456789";
const root = mkdtempSync(path.join(tmpdir(), "public-app-"));
let app: Awaited<ReturnType<typeof import("./public-app").createPublicApp>>;

beforeAll(async () => {
    vi.stubEnv("XDG_CONFIG_HOME", path.join(root, "config"));
    vi.stubEnv("XDG_DATA_HOME", path.join(root, "data"));
    vi.stubEnv("LOGIN_CODE", code);
    writeFileSync(path.join(root, "index.html"), "dashboard");
    const { createPublicApp } = await import("./public-app");
    app = await createPublicApp(url, root);
});

afterAll(() => {
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe("what a tunnel reaches", () => {
    it("asks an agent for a token, whatever host it claims", async () => {
        for (const host of ["mcp.example.com", "localhost"]) {
            const response = await app.request(`${url}/mcp`, { method: "POST", headers: { host } });
            expect(response.status).toBe(401);
            expect(response.headers.get("www-authenticate")).toContain("resource_metadata");
        }
    });

    it("shows the dashboard only with the access code", async () => {
        for (const route of ["/", "/api/status", "/?code=wrong"]) {
            expect((await app.request(`${url}${route}`)).status).toBe(401);
        }

        const login = await app.request(`${url}/?code=${code}`);
        expect(login.status).toBe(302);
        const cookie = login.headers.get("set-cookie")!.split(";")[0];

        const dashboard = await app.request(`${url}/`, { headers: { cookie } });
        expect(await dashboard.text()).toBe("dashboard");
    });
});
