import { Worker } from "node:worker_threads";
import { MAX_FILE_BYTES } from "./text-file";

const TIMEOUT_MS = 20_000;
const MAX_LINE_CHARS = 1000;

export type GrepOptions = {
    files: { abs: string; rel: string }[];
    pattern: string;
    flags: string;
    multiline: boolean;
    context: number;
    mode: "content" | "files_with_matches" | "count";
    /** Stop once this many output lines are found. */
    limit: number;
};

// Plain JavaScript in a string so it needs no bundling. Regex matching runs here, off the main thread,
// because a pattern like (a+)+$ can run for minutes and would freeze the whole server.
const WORKER_SOURCE = String.raw`
const { parentPort, workerData } = require("node:worker_threads");
const fs = require("node:fs");
const { files, pattern, flags, multiline, context, mode, limit, maxBytes, maxLine } = workerData;
const regex = new RegExp(pattern, multiline ? flags + "gms" : flags);

function decode(buffer) {
    if (buffer[0] === 0xff && buffer[1] === 0xfe) return new TextDecoder("utf-16le").decode(buffer);
    if (buffer[0] === 0xfe && buffer[1] === 0xff) return new TextDecoder("utf-16be").decode(buffer);
    return buffer.subarray(0, 8000).includes(0) ? null : new TextDecoder().decode(buffer);
}

function hitLines(text, lines) {
    const hits = new Set();
    if (!multiline) {
        lines.forEach((line, i) => regex.test(line) && hits.add(i));
        return hits;
    }
    let line = 0;
    let at = 0;
    for (const match of text.matchAll(regex)) {
        for (; at < match.index; at++) if (text[at] === "\n") line++;
        // A match ending in a line break does not include the next line.
        const breaks = match[0].replace(/\n$/, "").split("\n").length;
        for (let i = 0; i < breaks; i++) hits.add(line + i);
    }
    return hits;
}

function render(rel, lines, hits) {
    if (mode === "files_with_matches") return [rel];
    if (mode === "count") return [rel + ":" + hits.size];
    const shown = new Set();
    for (const hit of hits) {
        for (let i = Math.max(0, hit - context); i <= Math.min(lines.length - 1, hit + context); i++) shown.add(i);
    }
    const out = [];
    let previous = -1;
    for (const i of [...shown].sort((a, b) => a - b)) {
        if (context > 0 && previous !== -1 && i > previous + 1) out.push("--");
        const mark = hits.has(i) ? ":" : "-";
        const line = lines[i].length > maxLine ? lines[i].slice(0, maxLine) + "..." : lines[i];
        out.push(rel + mark + (i + 1) + mark + line);
        previous = i;
    }
    return out;
}

let found = 0;
for (const { abs, rel } of files) {
    let text;
    try {
        if (fs.statSync(abs).size > maxBytes) continue;
        text = decode(fs.readFileSync(abs));
    } catch {
        continue;
    }
    if (text === null) continue;
    text = text.replace(/\r\n/g, "\n");
    const lines = text.split("\n");
    const hits = hitLines(text, lines);
    if (hits.size === 0) continue;
    const out = render(rel, lines, hits);
    parentPort.postMessage(out);
    found += out.length;
    if (found >= limit) break;
}
parentPort.postMessage(null);
`;

/**
 * Searches files in order and returns the output lines. If the time limit is hit, which also stops a
 * catastrophic regex, returns what was found so far.
 */
export function grepFiles(options: GrepOptions): Promise<{ lines: string[]; timedOut: boolean }> {
    return new Promise((resolve, reject) => {
        const lines: string[] = [];
        const worker = new Worker(WORKER_SOURCE, {
            eval: true,
            workerData: { ...options, maxBytes: MAX_FILE_BYTES, maxLine: MAX_LINE_CHARS },
        });
        const finish = (timedOut: boolean) => {
            clearTimeout(timer);
            void worker.terminate();
            resolve({ lines, timedOut });
        };
        const timer = setTimeout(() => finish(true), TIMEOUT_MS);

        worker.on("message", (message: string[] | null) => {
            if (message === null) finish(false);
            else for (const line of message) lines.push(line);
        });
        worker.once("error", (error) => {
            clearTimeout(timer);
            reject(error);
        });
    });
}
