const PROTECTED_DIRS = new Set([".git", ".ssh", ".aws", ".gnupg", ".remote-harness"]);
const PROTECTED_FILES = new Set([
    ".bashrc",
    ".bash_profile",
    ".bash_login",
    ".profile",
    ".zshrc",
    ".zprofile",
    ".zshenv",
    ".gitconfig",
    ".npmrc",
    ".netrc",
    ".mcp.json",
]);
const PROTECTED_VSCODE = new Set(["tasks.json", "launch.json", "settings.json"]);
const ENV_TEMPLATE = /\.(example|sample|template)$/i;

const isEnvFile = (name: string) => /^\.env(\..+)?$/i.test(name) && !ENV_TEMPLATE.test(name);

const partsOf = (relativePath: string) =>
    relativePath
        .split(/[\\/]/)
        .filter(Boolean)
        .map((part) => part.toLowerCase());

const isClaudeConfig = (parts: string[]) => {
    const at = parts.lastIndexOf(".claude");
    const child = at === -1 ? undefined : parts[at + 1];
    return child !== undefined && (child === "commands" || /^settings.*\.json$/.test(child));
};

/** Files holding secrets, including this server's own data: neither readable nor writable through the file tools. */
export function isSecretPath(relativePath: string): boolean {
    const parts = partsOf(relativePath);
    const name = parts.at(-1) ?? "";
    return (
        parts.includes(".remote-harness") ||
        isEnvFile(name) ||
        name.endsWith(".pem") ||
        name === ".git-credentials" ||
        (parts.at(-2) === ".aws" && name === "credentials")
    );
}

/**
 * Files that can make something run later (git hooks and config, editor tasks, agent settings, shell start-up files) or that
 * hold credentials. The file tools refuse to modify them.
 */
export function isProtectedPath(relativePath: string): boolean {
    const parts = partsOf(relativePath);
    const name = parts.at(-1) ?? "";
    return (
        parts.some((part) => PROTECTED_DIRS.has(part)) ||
        PROTECTED_FILES.has(name) ||
        isSecretPath(relativePath) ||
        isClaudeConfig(parts) ||
        (parts.at(-2) === ".vscode" && PROTECTED_VSCODE.has(name))
    );
}
