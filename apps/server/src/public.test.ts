import { describe, expect, it } from "vite-plus/test";
import { publicApp } from "./public";

describe("what a tunnel reaches", () => {
    it("refuses everything, even a request that claims to be local", async () => {
        for (const path of ["/mcp", "/api/status", "/"]) {
            const response = await publicApp.request(path, { method: "POST", headers: { host: "localhost" } });
            expect(response.status).toBe(503);
        }
    });
});
