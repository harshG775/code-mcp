import { createMcpHandler } from "@modelcontextprotocol/server";
import { describe, expect, it } from "vite-plus/test";
import { createMcpServer } from "../server";

const handler = createMcpHandler(createMcpServer);

async function request<T>(method: string, params: object = {}): Promise<T> {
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

type Listed = { skills: { uri: string; frontmatter: { name: string } }[] };

describe("instructions and skills", () => {
    it("lists every skill, and serves its text", async () => {
        const { skills } = await request<Listed>("skills/list");
        expect(skills.map((skill) => skill.frontmatter.name)).toEqual(["edit-files", "review-changes", "run-commands"]);

        for (const { uri, frontmatter } of skills) {
            const { contents } = await request<{ contents: { text: string }[] }>("resources/read", { uri });
            expect(contents[0].text).toContain(`name: ${frontmatter.name}`);
        }
    });

    it("declares the extension, and names each skill in short instructions", async () => {
        const reply = await request<{ instructions: string; capabilities: { extensions?: object } }>("initialize", {
            protocolVersion: "2025-11-25",
            capabilities: {},
            clientInfo: { name: "test", version: "1" },
        });
        expect(reply.capabilities.extensions).toHaveProperty("io.modelcontextprotocol/skills");
        for (const name of ["edit-files", "review-changes", "run-commands"]) {
            expect(reply.instructions).toContain(`skill://${name}/SKILL.md`);
        }
        expect(reply.instructions.length).toBeLessThan(2000);
    });
});
