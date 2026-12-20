import { Worker } from "node:worker_threads";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
export const GREP_TIMEOUT_MS = 20_000;

// Plain JavaScript in a string so it needs no bundling. Regex matching runs here, off the main thread,
// because a pattern like (a+)+$ can run for minutes and would freeze the whole server.
const WORKER_SOURCE = `
const { parentPort, workerData } = require("node:worker_threads");
const fs = require("node:fs");
const regex = new RegExp(workerData.pattern, workerData.flags);
let found = 0;
for (const file of workerData.files) {
    let buffer;
    try {
        if (fs.statSync(file).size > workerData.maxBytes) continue;
        buffer = fs.readFileSync(file);
    } catch {
        continue;
    }
    if (buffer.subarray(0, 8000).includes(0)) continue;
    const lines = buffer.toString("utf8").split(/\\r?\\n/);
    const hits = [];
    for (let i = 0; i < lines.length; i++) if (regex.test(lines[i])) hits.push(i);
    if (hits.length === 0) continue;
    parentPort.postMessage({ file, hits });
    if (++found >= workerData.limit) break;
}
parentPort.postMessage(null);
`;

/**
 * Finds which lines of which files match, in file order, stopping after `limit` matching files.
 * Rejects if matching takes longer than the timeout, which also stops a catastrophic regex.
 */
export function findMatches(
    files: string[],
    pattern: string,
    flags: string,
    limit: number,
): Promise<Map<string, number[]>> {
    return new Promise((resolve, reject) => {
        const matches = new Map<string, number[]>();
        const worker = new Worker(WORKER_SOURCE, {
            eval: true,
            workerData: { files, pattern, flags, limit, maxBytes: MAX_FILE_BYTES },
        });

        const timer = setTimeout(() => {
            void worker.terminate();
            reject(
                new Error(
                    `Search took longer than ${GREP_TIMEOUT_MS / 1000}s and was stopped. The pattern may be too expensive: simplify it or narrow path/glob.`,
                ),
            );
        }, GREP_TIMEOUT_MS);

        worker.on("message", (message: { file: string; hits: number[] } | null) => {
            if (message === null) {
                clearTimeout(timer);
                void worker.terminate();
                resolve(matches);
            } else {
                matches.set(message.file, message.hits);
            }
        });
        worker.once("error", (error) => {
            clearTimeout(timer);
            reject(error);
        });
    });
}
