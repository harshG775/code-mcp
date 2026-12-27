import { describe, expect, it } from "vite-plus/test";
import { assertWritable, isSecret, resolveInWorkspace } from "./workspace";

describe("workspace guards", () => {
    it("refuses paths outside the workspace", async () => {
        await expect(resolveInWorkspace("../outside.txt")).rejects.toThrow("outside the workspace");
    });

    it("hides env files and server data, but not env templates", async () => {
        for (const file of [".env", ".remote-harness/.config/remote-harness/service.json"]) {
            expect(await isSecret(await resolveInWorkspace(file))).toBe(true);
        }
        expect(await isSecret(await resolveInWorkspace(".env.example"))).toBe(false);
    });

    it("refuses to modify git internals", async () => {
        await expect(assertWritable(await resolveInWorkspace(".git/config"))).rejects.toThrow("blocked");
    });
});
