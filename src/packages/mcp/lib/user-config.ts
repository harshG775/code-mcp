import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";

// Kept in the user's own config folder, not in the workspace, so that a project cannot grant itself permissions.
export const userConfigDir = () => path.join(process.env.XDG_CONFIG_HOME || path.join(homedir(), ".config"), "codemcp");
export const userConfigFile = () => path.join(userConfigDir(), "codemcp.json");

export const MODES = ["manual", "acceptEdits", "plan", "bypassPermissions"] as const;
export type Mode = (typeof MODES)[number];

const configSchema = z.strictObject({
    permissions: z
        .strictObject({
            defaultMode: z.enum(MODES).default("manual"),
            allow: z.array(z.string().regex(/^Bash\(.+\)$/, 'A rule looks like "Bash(git status)"')).default([]),
        })
        .prefault({}),
    trustedFolders: z.array(z.string()).default([]),
});

export type UserConfig = z.infer<typeof configSchema>;

const write = (config: UserConfig, flag: "w" | "wx") =>
    writeFileSync(userConfigFile(), `${JSON.stringify(config, null, 4)}\n`, { flag });

/** Read on every use, so a change takes effect at once. A file that cannot be read allows nothing: this throws. */
export function readUserConfig(): UserConfig {
    let text: string;
    try {
        text = readFileSync(userConfigFile(), "utf8");
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
        const config = configSchema.parse({});
        mkdirSync(userConfigDir(), { recursive: true });
        write(config, "wx");
        return config;
    }
    try {
        return configSchema.parse(JSON.parse(text));
    } catch (error) {
        const reason = error instanceof z.ZodError ? z.prettifyError(error) : String(error);
        throw new Error(`Invalid settings in ${userConfigFile()}:\n${reason}`);
    }
}

export function addTrustedFolder(folder: string) {
    const config = readUserConfig();
    write({ ...config, trustedFolders: [...config.trustedFolders, folder] }, "w");
}
