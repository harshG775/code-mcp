import { workspaceRoot } from "../lib/workspace";
import { skills } from "../skills";
import rules from "./instructions.md?raw";

/**
 * What a client is told when it connects, for its system prompt. Keep it short, because some clients cut long
 * instructions off; longer guidance belongs in a skill.
 */
export function serverInstructions(): string {
    const list = skills.entries.map(({ uri, frontmatter }) => `- ${uri}: ${frontmatter.description}`);
    return [
        `Tools operate on the workspace folder ${workspaceRoot()}.`,
        rules.trim(),
        ["Skills are longer guides. Read the matching resource before that kind of work:", ...list].join("\n"),
    ].join("\n\n");
}
