import { isUtf8 } from "node:buffer";
import { randomUUID } from "node:crypto";
import { access, constants, open, readFile, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { realpathOfExisting } from "./workspace";

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

const BOMS = {
    "utf-8-bom": Buffer.from([0xef, 0xbb, 0xbf]),
    "utf-16le": Buffer.from([0xff, 0xfe]),
    "utf-16be": Buffer.from([0xfe, 0xff]),
};
/** "unknown" is text that is not valid UTF-8 (an old code page): readable, but writing it back would damage it. */
export type Encoding = "utf-8" | keyof typeof BOMS | "unknown";

function detectEncoding(buffer: Buffer): Encoding {
    for (const [name, bom] of Object.entries(BOMS)) {
        if (buffer.subarray(0, bom.length).equals(bom)) return name as keyof typeof BOMS;
    }
    if (buffer.subarray(0, 8000).includes(0)) throw new Error("File appears to be binary.");
    return isUtf8(buffer) ? "utf-8" : "unknown";
}

export async function readText(abs: string): Promise<{ text: string; encoding: Encoding }> {
    const info = await stat(abs);
    if (!info.isFile()) throw new Error("Not a file. Use list_dir for folders.");
    if (info.size > MAX_FILE_BYTES) {
        throw new Error(`File is too large (${info.size} bytes, limit ${MAX_FILE_BYTES}). Use grep, or bash with sed.`);
    }
    const buffer = await readFile(abs);
    const encoding = detectEncoding(buffer);
    // TextDecoder drops the byte order mark; encodeText puts it back.
    return { text: new TextDecoder(encoding.startsWith("utf-16") ? encoding : "utf-8").decode(buffer), encoding };
}

export function encodeText(text: string, encoding: Encoding): Buffer {
    if (encoding === "unknown") {
        throw new Error("File is not valid UTF-8, and saving it here would damage its special characters.");
    }
    if (encoding === "utf-8") return Buffer.from(text, "utf8");
    if (encoding === "utf-8-bom") return Buffer.concat([BOMS[encoding], Buffer.from(text, "utf8")]);
    const body = Buffer.from(text, "utf16le");
    return Buffer.concat([BOMS[encoding], encoding === "utf-16be" ? body.swap16() : body]);
}

/** Windows refuses to replace a file while an editor or virus scanner has it open, usually for a moment. */
async function renameWithRetry(from: string, to: string) {
    for (let attempt = 1; ; attempt++) {
        try {
            return await rename(from, to);
        } catch (error) {
            const code = (error as NodeJS.ErrnoException).code ?? "";
            if (attempt === 6 || !["EPERM", "EACCES", "EBUSY"].includes(code)) throw error;
            await new Promise((resolve) => setTimeout(resolve, 30 * attempt));
        }
    }
}

/** Writes to a temporary file next to the target, then swaps it in, so a crash never leaves half a file. */
export async function writeAtomic(abs: string, data: Buffer, newFileMode = 0o666) {
    // Swapping would replace a symlink itself, so write where it points.
    const target = await realpathOfExisting(abs);
    const existing = await stat(target).catch(() => null);
    // The swap would succeed even on a read-only file, so check that first.
    if (existing) await access(target, constants.W_OK);

    const temp = path.join(path.dirname(target), `.${path.basename(target)}.${randomUUID().slice(0, 8)}.tmp`);
    try {
        const file = await open(temp, "wx", existing?.mode ?? newFileMode);
        try {
            await file.writeFile(data);
            await file.sync();
        } finally {
            await file.close();
        }
        await renameWithRetry(temp, target);
    } catch (error) {
        await rm(temp, { force: true });
        throw error;
    }
}
