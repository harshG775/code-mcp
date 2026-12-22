import { randomBytes, timingSafeEqual } from "node:crypto";

export { SETUP_TOKEN_HEADER } from "./setup-token-header";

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
    // Not console.log: dev tooling can forward console output to browsers.
    process.stdout.write(`\n[setup] Creating the owner account needs this setup code: ${token.value}\n\n`);
}

const CLAIM_MS = 30_000;
const claim = globalThis as typeof globalThis & { __ownerClaimUntil?: number };

/**
 * Lets one owner sign-up at a time. The claim is taken before any await, so two concurrent requests
 * cannot both pass; if the first fails, the claim lapses after 30 seconds.
 */
export function claimOwnerSignup(): boolean {
    if ((claim.__ownerClaimUntil ?? 0) > Date.now()) return false;
    claim.__ownerClaimUntil = Date.now() + CLAIM_MS;
    return true;
}

export function isValidSetupToken(candidate: string | null | undefined): boolean {
    if (!candidate) return false;
    const expected = Buffer.from(current().value);
    const received = Buffer.from(candidate);
    return received.length === expected.length && timingSafeEqual(received, expected);
}
