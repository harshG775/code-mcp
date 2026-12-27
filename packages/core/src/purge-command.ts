import { purge } from "./purge";

// `cli.ts purge`: frees the space taken by undo copies and recorded tool calls.

const USAGE = `cli.ts purge          show what is kept, deleting nothing
cli.ts purge 30       delete what is older than 30 days
cli.ts purge '*'      delete all of it`;

const DAY_MS = 24 * 60 * 60_000;

const size = (bytes: number) =>
    bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Runs the command with what follows "purge", and returns the exit code. */
export function purgeCommand([age, ...extra]: string[]): number {
    // An unquoted * arrives as a list of file names, which this refuses.
    if (extra.length > 0 || (age !== undefined && age !== "*" && !/^\d+$/.test(age))) {
        process.stderr.write(`Give a number of days, or '*' with its quotes.\n\n${USAGE}\n`);
        return 1;
    }

    const remove = age !== undefined;
    const before = age === undefined || age === "*" ? Number.POSITIVE_INFINITY : Date.now() - Number(age) * DAY_MS;
    const found = purge(before, { remove });
    for (const { workspace, copies, calls, bytes } of found) {
        process.stdout.write(`${workspace}: ${copies} undo copies, ${calls} calls, ${size(bytes)}\n`);
    }
    const total = found.reduce((sum, entry) => sum + entry.bytes, 0);
    const summary = found.length === 0 ? "Nothing to delete." : `${remove ? "Deleted" : "Kept"}: ${size(total)}`;
    process.stdout.write(`${summary}\n${remove ? "" : `\n${USAGE}\n`}`);
    return 0;
}
