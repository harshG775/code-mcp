export type GrantLevel = "read" | "write" | "full";

/** Client-safe description of the access levels (grants.ts holds the server code). */
export const LEVEL_OPTIONS: { level: GrantLevel; title: string; description: string }[] = [
    { level: "read", title: "Read only", description: "Read and search files. Nothing can be changed." },
    { level: "write", title: "Read and write", description: "Also create and edit files in the workspace." },
    {
        level: "full",
        title: "Read, write and shell",
        description: "Also run shell commands. You approve each command unless you turn that off.",
    },
];
