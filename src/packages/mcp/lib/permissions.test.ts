import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { toolCallsFile } from "../../data-dir";
import { createMcpServer } from "../server";
import { isAllowed, setAsker } from "./permissions";
import { type Answer, localTerminal, nextMode, setStartMode } from "./terminal";
import { remoteTerminal, serveTerminal } from "./terminal-channel";
import { readUserConfig } from "./user-config";

const handler = createMcpHandler(createMcpServer);
const home = process.cwd();
const root = realpathSync(mkdtempSync(path.join(tmpdir(), "remote-harness-perm-")));
const config = path.join(root, "config-home/remote-harness/remote-harness.json");

let answer: Answer = "no";
const questions: string[] = [];

async function request<T>(method: string, params: object): Promise<T> {
    const response = await handler.fetch(
        new Request("http://localhost/mcp", {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        }),
    );
    const body = await response.text();
    const json = body.startsWith("{") ? body : (body.split("data: ").at(-1) ?? "");
    return (JSON.parse(json) as { result: T }).result;
}

async function call(name: string, args: object = {}): Promise<string> {
    const result = await request<{ content: { text: string }[]; isError?: boolean }>("tools/call", {
        name,
        arguments: args,
    });
    return `${result.isError ? "ERROR: " : ""}${result.content[0].text}`;
}

const settings = (defaultMode: string, extra: { allow?: string[]; trusted?: boolean; projects?: object } = {}) =>
    writeFileSync(
        config,
        JSON.stringify({
            permissions: { defaultMode, allow: extra.allow ?? [] },
            trustedFolders: extra.trusted === false ? [] : [root],
            projects: extra.projects ?? {},
        }),
    );

/** A call of every tool that changes something, which must all go through the permission check. */
const changes: Record<string, object> = {
    write_file: { file_path: "new.txt", content: "x" },
    edit_file: { file_path: "kept.txt", old_string: "kept", new_string: "x" },
    delete_file: { file_path: "kept.txt" },
    move_file: { from: "kept.txt", to: "moved.txt" },
    restore_file: { file_path: "kept.txt" },
    bash: { command: "echo x > ran.txt" },
};

beforeAll(() => {
    mkdirSync(path.dirname(config), { recursive: true });
    process.env.XDG_CONFIG_HOME = path.join(root, "config-home");
    process.env.XDG_DATA_HOME = path.join(root, "data-home");
    process.chdir(root);
    writeFileSync("kept.txt", "kept");
    setAsker(async (question) => {
        questions.push(question);
        return answer;
    });
});
afterAll(() => {
    process.chdir(home);
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

describe("permissions", () => {
    it("starts in manual mode, trusting no folder", () => {
        expect(readUserConfig()).toEqual({
            permissions: { defaultMode: "manual", allow: [] },
            trustedFolders: [],
            projects: {},
        });
    });

    it("guards every tool that changes something", async () => {
        const { tools } = await request<{ tools: { name: string; annotations: { readOnlyHint: boolean } }[] }>(
            "tools/list",
            {},
        );
        const changing = tools.filter((tool) => !tool.annotations.readOnlyHint).map((tool) => tool.name);
        // These two only change the server's own list, or stop a command that was already allowed.
        expect(changing.sort()).toEqual([...Object.keys(changes), "kill_task", "todo_write"].sort());
    });

    it.each([
        ["an untrusted folder", () => settings("bypassPermissions", { trusted: false }), "not trusted"],
        ["plan mode", () => settings("plan"), "plan mode"],
    ])("is read-only in %s", async (_, apply, reason) => {
        apply();
        for (const [name, args] of Object.entries(changes)) {
            expect(await call(name, args)).toContain(reason);
        }
        expect(await call("read_file", { file_path: "kept.txt" })).toContain("kept");
        expect(existsSync("new.txt") || existsSync("ran.txt") || existsSync("moved.txt")).toBe(false);
    });

    it("asks before changes and commands in manual mode", async () => {
        settings("manual");
        answer = "no";
        for (const [name, args] of Object.entries(changes)) {
            expect(await call(name, args)).toContain("did not approve");
        }
        answer = "unavailable";
        expect(await call("bash", changes.bash)).toContain("cannot read an answer");
        expect(existsSync("new.txt") || existsSync("ran.txt") || existsSync("moved.txt")).toBe(false);

        answer = "yes";
        expect(await call("write_file", changes.write_file)).toContain("Created");
        expect(await call("bash", { command: "echo approved" })).toContain("approved");
    });

    it("shows characters that could hide part of a command", async () => {
        settings("manual");
        answer = "no";
        await call("bash", { command: "echo hidden\r\u001B[2Kecho safe\u202E" });
        expect(questions.at(-1)).toContain("echo hidden\\u{d}\\u{1b}[2Kecho safe\\u{202e}");
    });

    it("lets file changes through in acceptEdits mode, but not commands", async () => {
        settings("acceptEdits");
        answer = "no";
        expect(await call("write_file", { file_path: "free.txt", content: "x" })).toContain("Created");
        expect(await call("bash", changes.bash)).toContain("did not approve");
    });

    it("runs allowed commands without asking", async () => {
        settings("manual", { allow: ["Bash(echo *)"] });
        answer = "no";
        expect(await call("bash", { command: "echo allowed" })).toContain("allowed");
        expect(await call("bash", { command: "echo a && touch ran.txt" })).toContain("did not approve");
        expect(existsSync("ran.txt")).toBe(false);
    });

    it("applies a project's rules in its own folder and those inside it", async () => {
        answer = "no";
        const project = (permissions: object) => ({ permissions });
        const elsewhere = path.join(root, "elsewhere");

        settings("manual", { projects: { [elsewhere]: project({ defaultMode: "bypassPermissions" }) } });
        expect(await call("bash", { command: "echo other" })).toContain("did not approve");

        settings("manual", {
            allow: ["Bash(echo global)"],
            projects: { [path.dirname(root)]: project({ allow: ["Bash(echo mine)"] }) },
        });
        expect(await call("bash", { command: "echo global" })).toContain("global");
        expect(await call("bash", { command: "echo mine" })).not.toContain("ERROR");

        // The closest entry wins.
        settings("bypassPermissions", {
            projects: {
                [path.dirname(root)]: project({ defaultMode: "acceptEdits" }),
                [root]: project({ defaultMode: "plan" }),
            },
        });
        expect(await call("bash", changes.bash)).toContain("plan mode");

        settings("bypassPermissions", { projects: { "some/folder": project({ defaultMode: "plan" }) } });
        expect(await call("bash", changes.bash)).toContain("full path");
        expect(existsSync("ran.txt")).toBe(false);
    });

    it("records each call and how permission was settled, without file contents", async () => {
        rmSync(toolCallsFile(), { force: true });
        settings("manual", { allow: ["Bash(echo *)"] });
        answer = "no";
        await call("write_file", { file_path: "new.txt", content: "private text" });
        await call("bash", { command: "echo recorded" });
        answer = "yes";
        await call("bash", { command: "echo x && exit 3" });
        await call("read_file", { file_path: "missing.txt" });
        settings("plan");
        await call("bash", changes.bash);

        const lines = readFileSync(toolCallsFile(), "utf8").trim().split("\n");
        const calls = lines.map((line) => JSON.parse(line));
        expect(calls.map(({ tool, status, permission, exitCode }) => [tool, status, permission, exitCode])).toEqual([
            ["write_file", "refused", "denied", undefined],
            ["bash", "ok", "rule", 0],
            ["bash", "failed", "approved", 3],
            ["read_file", "failed", undefined, undefined],
            ["bash", "refused", "blocked", undefined],
        ]);
        expect(calls[0].args).toEqual({ file_path: "new.txt", content: "(12 characters)" });
    });

    it("matches a rule to one command only", () => {
        const rules = ["Bash(git status)", "Bash(vp test *)", "Bash(a && b)"];
        for (const command of ["git status", "vp test", "vp test src", "a && b"]) {
            expect(isAllowed(command, rules)).toBe(true);
        }
        const others = [
            "git status -s",
            "vp testx",
            "vp test; rm x",
            "vp test $(rm x)",
            "vp test > x",
            "vp test\nrm x",
        ];
        for (const command of others) expect(isAllowed(command, rules)).toBe(false);
    });

    it("keeps the server's own files from the file tools, in a workspace that contains them", async () => {
        settings("bypassPermissions");
        writeFileSync(path.join(root, "config-home/remote-harness/service.json"), "needle");
        mkdirSync(path.join(root, "data-home/remote-harness"), { recursive: true });
        writeFileSync(path.join(root, "data-home/remote-harness/remote-harness.db"), "needle");
        for (const file_path of [
            "config-home/remote-harness/service.json",
            "data-home/remote-harness/remote-harness.db",
        ]) {
            expect(await call("read_file", { file_path })).toContain("blocked");
            expect(await call("write_file", { file_path, content: "{}" })).toContain("permission settings and data");
            expect(await call("delete_file", { file_path })).toContain("permission settings and data");
        }
        expect(await call("grep", { pattern: "needle" })).toBe("No matches.");
    });

    it("goes round the modes with the m key, never into bypassPermissions", () => {
        expect(["manual", "acceptEdits", "plan", "bypassPermissions"].map((mode) => nextMode(mode as never))).toEqual([
            "acceptEdits",
            "plan",
            "manual",
            "manual",
        ]);
    });

    it("lets another thread ask and read the mode", async () => {
        const asked: string[] = [];
        const channel = serveTerminal({
            mode: async () => "plan",
            ask: async (question, options) => {
                asked.push(question);
                if (question === "quick") return "yes";
                await new Promise((resolve) => options?.signal?.addEventListener("abort", resolve));
                return "no";
            },
        });
        expect(await remoteTerminal.mode()).toBe("plan");
        expect(await remoteTerminal.ask("quick")).toBe("yes");
        const client = new AbortController();
        const slow = remoteTerminal.ask("slow", { signal: client.signal });
        setTimeout(() => client.abort(), 50);
        expect(await slow).toBe("no");
        expect(asked).toEqual(["quick", "slow"]);
        channel.close();
    });

    it("drops open questions when serving starts again, as on a Vite restart", async () => {
        let dropped: (() => void) | undefined;
        const aborted = new Promise<void>((resolve) => (dropped = resolve));
        const ask = async (_: string, options?: { signal?: AbortSignal }) => {
            await new Promise((resolve) => options?.signal?.addEventListener("abort", resolve));
            dropped?.();
            return "no" as const;
        };
        const client = new AbortController();
        serveTerminal({ ask, mode: async () => "plan" });
        const pending = remoteTerminal.ask("open", { signal: client.signal });
        await new Promise((resolve) => setTimeout(resolve, 50));

        const next = serveTerminal({ ask: async () => "yes", mode: async () => "manual" });
        await aborted;
        expect(await remoteTerminal.ask("new")).toBe("yes");
        client.abort();
        void pending;
        next.close();
    });

    // Last but one: the mode given at start stays for the rest of the file.
    it("lets the mode given at start override the settings", async () => {
        settings("bypassPermissions");
        setStartMode("plan");
        setStartMode("acceptEdits");
        expect(await localTerminal.mode()).toBe("plan");
        expect(await call("bash", changes.bash)).toContain("plan mode");
    });

    it("allows nothing when the settings cannot be read", async () => {
        writeFileSync(config, '{ "permissions": { "defaultMode": "auto" } }');
        expect(await call("bash", changes.bash)).toContain("Invalid settings");
        expect(existsSync("ran.txt")).toBe(false);
    });
});
