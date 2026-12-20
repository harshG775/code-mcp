import { randomBytes, timingSafeEqual } from "node:crypto";

export const SETUP_TOKEN_HEADER = "x-setup-token";

const state = globalThis as typeof globalThis & { __setupToken?: { value: string; announced: boolean } };

function current() {
    state.__setupToken ??= {
        value: process.env.OWNER_SETUP_TOKEN || randomBytes(16).toString("hex"),
        announced: false,
    };
    return state.__setupToken;
}

/** Prints the one-time setup code to the server console, where only the machine's owner can see it. */
export function announceSetupToken() {
    const token = current();
    if (token.announced) return;
    token.announced = true;
    console.log(`\n[setup] Creating the owner account needs this setup code: ${token.value}\n`);
}

export function isValidSetupToken(candidate: string | null | undefined): boolean {
    if (!candidate) return false;
    const expected = Buffer.from(current().value);
    const received = Buffer.from(candidate);
    return received.length === expected.length && timingSafeEqual(received, expected);
}
