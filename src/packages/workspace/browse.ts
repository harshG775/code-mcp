import { access, readdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type BrowseResult = {
    path: string | null;
    parent: string | null;
    folders: { name: string; path: string }[];
};

async function listDrives(): Promise<BrowseResult> {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
    const checks = await Promise.all(
        letters.map((letter) =>
            access(`${letter}:\\`).then(
                () => `${letter}:\\`,
                () => null,
            ),
        ),
    );
    const folders = checks
        .filter((drive): drive is string => drive !== null)
        .map((drive) => ({ name: drive, path: drive }));
    return { path: null, parent: null, folders };
}

/**
 * Lists the sub-folders of a directory on the server's machine, for the workspace folder picker.
 * No input starts in the user's home folder; an empty string means the drive list (Windows only).
 */
export async function browseDirectories(input?: string): Promise<BrowseResult> {
    if (input === undefined) return browseDirectories(os.homedir());
    if (input === "") return process.platform === "win32" ? listDrives() : browseDirectories(os.homedir());

    const dir = path.resolve(input);
    const entries = await readdir(dir, { withFileTypes: true });
    const folders = entries
        .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
        .map((entry) => ({ name: entry.name, path: path.join(dir, entry.name) }))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));

    const parent = path.dirname(dir);
    // At a filesystem root, `dirname` returns the root itself: go back to the drive list on Windows.
    const atRoot = parent === dir;
    return {
        path: dir,
        parent: atRoot ? (process.platform === "win32" ? "" : null) : parent,
        folders,
    };
}
