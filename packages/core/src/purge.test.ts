import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { purge } from "./purge";

const root = mkdtempSync(path.join(tmpdir(), "remote-harness-purge-"));
const project = path.join(root, "remote-harness/projects/app-0123456789ab");
const file = (name: string) => path.join(project, name);
const OLD = Date.parse("2026-01-01");
const NEW = Date.parse("2026-03-01");
const call = (time: number) => JSON.stringify({ at: new Date(time), tool: "bash" });

beforeAll(() => {
    process.env.XDG_DATA_HOME = root;
    mkdirSync(file("snapshots"), { recursive: true });
    mkdirSync(file("tasks"), { recursive: true });
    for (const time of [OLD, NEW]) {
        writeFileSync(file(`snapshots/${time}-000.json`), "{}");
        writeFileSync(file(`snapshots/${time}-000.bin`), "copy");
    }
    writeFileSync(file("tool-calls.jsonl"), `${call(OLD)}\n${call(NEW)}\n`);
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("purge", () => {
    it("shows what is there without deleting it", () => {
        const [found] = purge(Number.POSITIVE_INFINITY);
        expect(found).toMatchObject({ workspace: "app-0123456789ab", copies: 2, calls: 2 });
        expect(existsSync(file(`snapshots/${OLD}-000.bin`))).toBe(true);
    });

    it("deletes only what is older", () => {
        const [found] = purge(Date.parse("2026-02-01"), { remove: true });
        expect(found).toMatchObject({ copies: 1, calls: 1 });
        expect(existsSync(file(`snapshots/${OLD}-000.bin`))).toBe(false);
        expect(existsSync(file(`snapshots/${NEW}-000.bin`))).toBe(true);
        expect(readFileSync(file("tool-calls.jsonl"), "utf8")).toBe(`${call(NEW)}\n`);
    });

    it("keeps the records of running commands", () => {
        mkdirSync(file("tasks"), { recursive: true });
        writeFileSync(file("tasks/1.json"), "{}");
        purge(Number.POSITIVE_INFINITY, { remove: true });
        expect(existsSync(file("tool-calls.jsonl"))).toBe(false);
        expect(existsSync(file("snapshots"))).toBe(false);
        expect(existsSync(file("tasks/1.json"))).toBe(true);
    });
});
