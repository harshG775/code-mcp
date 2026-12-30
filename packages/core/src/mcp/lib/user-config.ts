import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { APP_NAME } from "../../constants";
import { configDir } from "../../data-dir";
import { isInside } from "./workspace";

// Kept in the user's home folder, not in the workspace, so that a project cannot grant itself permissions.
export const userConfigFile = () => path.join(configDir(), `${APP_NAME}.json`);

export const MODES = ["manual", "acceptEdits", "plan", "bypassPermissions"] as const;
export type Mode = (typeof MODES)[number];

const mode = z.enum(MODES);
const allow = z.array(z.string().regex(/^Bash\(.+\)$/, 'A rule looks like "Bash(git status)"')).default([]);

const configSchema = z.strictObject({
    serverUrl: z.url().optional(),
    tunnel: z.enum(["opentunnel", "cloudflare"]).optional(),
    permissions: z
        .strictObject({
            defaultMode: mode.default("manual"),
            allow,
        })
        .prefault({}),
    trustedFolders: z.array(z.string()).default([]),
    projects: z
        .record(
            z.string(),
            z.strictObject({ permissions: z.strictObject({ defaultMode: mode.optional(), allow }).prefault({}) }),
        )
        // A relative path would match no folder, and so silently drop a stricter mode.
        .refine(
            (projects) => Object.keys(projects).every((folder) => path.isAbsolute(folder)),
            "Name each project by its full path",
        )
        .default({}),
});

export type UserConfig = z.infer<typeof configSchema>;

export function realPath(folder: string) {
    try {
        return realpathSync.native(folder);
    } catch {
        return path.resolve(folder);
    }
}

/** The permissions in `folder`: those of the closest "projects" entry holding it, on top of the ones for every folder. */
export function permissionsFor({ permissions, projects }: UserConfig, folder: string) {
    const here = realPath(folder);
    const [closest] = Object.entries(projects)
        .map(([name, project]) => ({ name, root: realPath(name), ...project.permissions }))
        .filter(({ root }) => isInside(root, here))
        .sort((a, b) => b.root.length - a.root.length);
    return {
        project: closest?.name,
        defaultMode: closest?.defaultMode ?? permissions.defaultMode,
        allow: [...permissions.allow, ...(closest?.allow ?? [])],
    };
}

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
        mkdirSync(configDir(), { recursive: true });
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
