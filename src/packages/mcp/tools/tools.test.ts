import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { createMcpServer } from "../server";

const handler = createMcpHandler(createMcpServer);
const home = process.cwd();
const root = realpathSync(mkdtempSync(path.join(tmpdir(), "codemcp-test-")));

type Reply = { result: { content: { text: string }[]; isError?: boolean } };

/** Calls a tool the way a client does. Failures come back as text starting with "ERROR: ". */
async function call(name: string, args: object = {}, signal?: AbortSignal): Promise<string> {
    const response = await handler.fetch(
        new Request("http://localhost/mcp", {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
            signal,
        }),
    );
    const body = await response.text();
    const json = body.startsWith("{") ? body : (body.split("data: ").at(-1) ?? "");
    const { result } = JSON.parse(json) as Reply;
    return `${result.isError ? "ERROR: " : ""}${result.content[0].text}`;
}

const file = (name: string) => path.join(root, name);
const put = (name: string, content: string | Buffer) => {
    mkdirSync(path.dirname(file(name)), { recursive: true });
    writeFileSync(file(name), content);
};
const text = (name: string) => readFileSync(file(name), "utf8");
const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...args], {
        cwd: root,
        stdio: "ignore",
    });
const taskId = (reply: string) => /task (\w{8})/.exec(reply)?.[1] ?? "";

beforeAll(() => {
    process.chdir(root);
    git("init");
});
afterAll(() => {
    process.chdir(home);
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe("changing files", () => {
    it("requires reading before editing, and again after an outside change", async () => {
        put("stale.txt", "one");
        const edit = { file_path: "stale.txt", old_string: "one", new_string: "two" };
        expect(await call("edit_file", edit)).toContain("has not been read");
        await call("read_file", { file_path: "stale.txt" });
        await new Promise((resolve) => setTimeout(resolve, 20));
        put("stale.txt", "one!");
        expect(await call("edit_file", edit)).toContain("modified since");
    });

    it("keeps CRLF line endings", async () => {
        put("crlf.txt", "a\r\nb\r\nc\r\n");
        await call("read_file", { file_path: "crlf.txt" });
        await call("edit_file", { file_path: "crlf.txt", old_string: "a\nb", new_string: "x\ny" });
        expect(text("crlf.txt")).toBe("x\r\ny\r\nc\r\n");
    });

    it("edits UTF-16 without changing the encoding, and refuses to damage unknown encodings", async () => {
        put("utf16.txt", Buffer.from("\uFEFFhéllo", "utf16le"));
        expect(await call("read_file", { file_path: "utf16.txt" })).toBe("     1\théllo");
        await call("edit_file", { file_path: "utf16.txt", old_string: "héllo", new_string: "bye" });
        expect(readFileSync(file("utf16.txt")).toString("utf16le")).toBe("\uFEFFbye");

        put("latin1.txt", Buffer.from([0x61, 0xe9]));
        await call("read_file", { file_path: "latin1.txt" });
        const edit = { file_path: "latin1.txt", old_string: "a", new_string: "b" };
        expect(await call("edit_file", edit)).toContain("not valid UTF-8");
    });

    it("applies parallel edits of one file without losing any", async () => {
        const names = Array.from({ length: 10 }, (_, i) => `<${i}>`);
        put("parallel.txt", names.join("\n"));
        await call("read_file", { file_path: "parallel.txt" });
        await Promise.all(
            names.map((name) => call("edit_file", { file_path: "parallel.txt", old_string: name, new_string: "ok" })),
        );
        expect(text("parallel.txt")).toBe(names.map(() => "ok").join("\n"));
    });

    it("undoes edits, deletions and creations", async () => {
        put("undo.txt", "first");
        await call("read_file", { file_path: "undo.txt" });
        await call("edit_file", { file_path: "undo.txt", old_string: "first", new_string: "second" });
        await call("delete_file", { file_path: "undo.txt" });
        expect(() => text("undo.txt")).toThrow();
        await call("restore_file", { file_path: "undo.txt" });
        expect(text("undo.txt")).toBe("second");

        const list = await call("restore_file", { file_path: "undo.txt", snapshot: "nope" });
        const beforeEdit = /(\S+) {2}before edit/.exec(list)?.[1];
        await call("restore_file", { file_path: "undo.txt", snapshot: beforeEdit });
        expect(text("undo.txt")).toBe("first");

        await call("write_file", { file_path: "new/file.txt", content: "x" });
        await call("restore_file", { file_path: "new/file.txt" });
        expect(() => text("new/file.txt")).toThrow();
    });

    it("moves without overwriting, and changes letter case", async () => {
        put("from.txt", "from");
        put("taken.txt", "taken");
        expect(await call("move_file", { from: "from.txt", to: "taken.txt" })).toContain("already exists");
        await call("move_file", { from: "from.txt", to: "deep/From.txt" });
        await call("move_file", { from: "deep/From.txt", to: "deep/from.txt" });
        expect(await call("list_dir", { path: "deep" })).toBe("from.txt (4 bytes)");
    });

    it("blocks protected and secret files", async () => {
        put(".env", "SECRET=1");
        put("key.pem", "SECRET=1");
        for (const name of [".env", "key.pem", ".codemcp/x"]) {
            expect(await call("read_file", { file_path: name })).toContain("blocked");
        }
        for (const name of [".git/hooks/x", ".claude/settings.local.json", ".claude/commands/x.md", ".mcp.json"]) {
            expect(await call("write_file", { file_path: name, content: "" })).toContain("blocked");
        }
        expect(await call("move_file", { from: ".env", to: "plain.txt" })).toContain("blocked");
        expect(await call("grep", { pattern: "SECRET=1" })).toBe("No matches.");
    });
});

describe("reading and searching", () => {
    it("caps read_file and says how to continue", async () => {
        put("big.txt", `${"x".repeat(1000)}\n`.repeat(500));
        const reply = await call("read_file", { file_path: "big.txt" });
        expect(reply.length).toBeLessThan(81_000);
        expect(reply).toMatch(/pass offset \d+ to continue/);
    });

    it("finds hidden files, and ignored ones only when asked for by path", async () => {
        put(".gitignore", "node_modules\n.codemcp\n");
        put(".github/ci.yml", "needle");
        put("node_modules/dep/index.js", "needle");
        expect(await call("glob", { pattern: "**/*.{yml,js}" })).toBe(".github/ci.yml");
        expect(await call("grep", { pattern: "needle" })).toBe(".github/ci.yml");
        expect(await call("glob", { pattern: "*.js", path: "node_modules/dep" })).toBe("node_modules/dep/index.js");
    });

    it("pages through glob and grep results", async () => {
        for (const n of [1, 2, 3]) put(`page/${n}.md`, "hit\nhit");
        expect(await call("glob", { pattern: "page/*", limit: 2 })).toContain("showing 1-2 of 3; pass offset 2");
        expect((await call("glob", { pattern: "page/*", limit: 2, offset: 2 })).split("\n")).toHaveLength(1);
        const args = { pattern: "hit", path: "page", output_mode: "content", head_limit: 4 };
        expect(await call("grep", args)).toContain("pass offset 4");
        expect(await call("grep", { ...args, offset: 4 })).toBe("page/3.md:1:hit\npage/3.md:2:hit");
    });

    it("greps by type and across lines", async () => {
        put("multi/a.ts", "zero\r\nstart(\r\n  arg\r\n)\r\n");
        put("multi/a.py", "start(\n");
        expect(await call("grep", { pattern: "start", path: "multi", type: "ts" })).toBe("multi/a.ts");
        const args = { pattern: "start\\(.*?\\)", path: "multi", output_mode: "content" };
        expect(await call("grep", args)).toBe("No matches.");
        expect(await call("grep", { ...args, multiline: true })).toBe(
            "multi/a.ts:2:start(\nmulti/a.ts:3:  arg\nmulti/a.ts:4:)",
        );
    });

    it("shows git changes without secret files", async () => {
        put("tracked.txt", "old\n");
        git("add", "-f", "tracked.txt", ".env");
        git("commit", "-m", "x");
        put("tracked.txt", "new\n");
        put(".env", "SECRET=2");
        expect(await call("git_status")).toContain(" M tracked.txt");
        const diff = await call("git_diff", { ref: "HEAD" });
        expect(diff).toContain("+new");
        expect(diff).not.toContain("SECRET");
        expect(await call("git_diff", { ref: "--output=x" })).toContain("Not a commit");
    });

    it("gives the project overview", async () => {
        put("AGENTS.md", "Use tabs.");
        await call("todo_write", { todos: [{ content: "Ship it", status: "in_progress" }] });
        const context = await call("get_project_context");
        for (const part of [root, "## Git", "tracked.txt", "[>] Ship it", "Use tabs."]) expect(context).toContain(part);
    });
});

describe("commands", () => {
    it("moves a slow command to the background instead of killing it", async () => {
        const reply = await call("bash", { command: "echo one; sleep 2; echo two", timeout: 1000 });
        expect(reply).toContain("Still running");
        const rest = await call("bash_output", { task_id: taskId(reply), wait_seconds: 20 });
        expect(rest).toMatch(/^two\n[^]*exited with code 0/);
        const full = await call("bash_output", { task_id: taskId(reply), full: true });
        expect(full).toMatch(/^one\ntwo\n/);
    }, 30_000);

    it("keeps a command running when the client goes away", async () => {
        const client = new AbortController();
        const pending = call("bash", { command: "sleep 2; echo survived" }, client.signal).catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, 1000));
        client.abort();
        await pending;
        const line = (await call("list_tasks")).split("\n").find((entry) => entry.includes("survived"));
        expect(line).toContain("still running");
        const id = line?.slice(0, 8);
        expect(await call("bash_output", { task_id: id, wait_seconds: 20 })).toContain("survived\n");
    }, 30_000);

    it("tracks what a command leaves running, until it is stopped", async () => {
        const records = () => readdirSync(file(".codemcp/.local/share/codemcp/tasks"));
        const reply = await call("bash", { command: "sleep 60 >/dev/null 2>&1 &" });
        expect(reply).toContain("left processes running");
        const id = taskId(reply);
        expect(await call("list_tasks")).toMatch(new RegExp(`${id}.*left processes running`));
        expect(records()).toEqual([`${id}.json`]);

        expect(await call("kill_task", { task_id: id })).toBe(`Stopped task ${id}.`);
        expect(records()).toEqual([]);
        expect(await call("kill_task", { task_id: id })).toContain("already finished");
    }, 30_000);

    it("stops a command", async () => {
        const id = taskId(await call("bash", { command: "sleep 60", run_in_background: true }));
        expect(await call("kill_task", { task_id: id })).toBe(`Stopped task ${id}.`);
        expect(await call("bash_output", { task_id: id })).toContain("stopped after");
    }, 30_000);
});
