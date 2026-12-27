import { memorySkillFiles, SkillsExtension } from "@modelcontextprotocol/server/ext/skills";

// Every folder here with a SKILL.md is a skill. The files are bundled into the build, so none are read from disk
// when the server runs. Only Markdown files are included.
const markdown = import.meta.glob<string>("./**/*.md", { query: "?raw", import: "default", eager: true });

/** Skills over MCP (SEP-2640). `strict` makes a broken skill an error instead of silently leaving it out. */
export const skills = await SkillsExtension.load(
    memorySkillFiles(Object.fromEntries(Object.entries(markdown).map(([file, text]) => [file.slice(2), text]))),
    { strict: true },
);
