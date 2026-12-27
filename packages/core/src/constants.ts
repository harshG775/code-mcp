// What this server is, and where it listens. A limit that only one tool uses stays in that tool's file.
// This file is also loaded by build config.ts, so it imports nothing.

/** Also names the folders and files in the user's home: changing it leaves the old settings and data behind. */
export const APP_NAME = "remote-harness";
/** The name, title and description that AI apps are shown when they connect. */
export const APP_TITLE = "Remote Harness";
export const APP_DESCRIPTION =
    "Lets web AI apps such as Claude, ChatGPT and Gemini work in a folder on your own computer. The AI app runs the loop; this server gives it tools for files, search, git and commands, with your permission.";
export const APP_VERSION = "1.0.0";

/** Only this computer can connect. */
export const DEFAULT_HOST = "127.0.0.1";
