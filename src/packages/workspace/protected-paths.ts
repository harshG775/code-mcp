import path from "node:path";

const PROTECTED_DIRS = new Set([".git", ".ssh", ".aws", ".gnupg"]);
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
]);
const PROTECTED_VSCODE = new Set(["tasks.json", "launch.json", "settings.json"]);
const ENV_TEMPLATE = /\.(example|sample|template)$/i;

const isEnvFile = (name: string) => /^\.env(\..+)?$/i.test(name) && !ENV_TEMPLATE.test(name);

/** Files holding secrets: neither readable nor writable through the file tools. */
export function isSecretFile(relativePath: string): boolean {
    return isEnvFile(path.basename(relativePath));
}

/**
 * Files that can make something run later without a bash approval (git hooks and config, editor tasks,
 * shell start-up files) or that hold credentials. The file tools refuse to modify them.
 */
export function isProtectedPath(relativePath: string): boolean {
    const parts = relativePath
        .split(/[\\/]/)
        .filter(Boolean)
        .map((part) => part.toLowerCase());
    const name = parts.at(-1) ?? "";
    const dirs = parts.slice(0, -1);
    return (
        parts.some((part) => PROTECTED_DIRS.has(part)) ||
        PROTECTED_FILES.has(name) ||
        isEnvFile(name) ||
        (dirs.at(-1) === ".vscode" && PROTECTED_VSCODE.has(name))
    );
}
