import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getCookie, setCookie } from "hono/cookie";
import { defineMiddleware } from "hono/handler";

const configured = process.env.LOGIN_CODE;
delete process.env.LOGIN_CODE;
if (configured && configured.length < 16) throw new Error("LOGIN_CODE must be at least 16 characters");

export const loginCode = configured || randomBytes(16).toString("base64url");
const session = createHmac("sha256", loginCode).update("session").digest("base64url");

const hash = (value: string) => createHash("sha256").update(value).digest();
const matches = (a: string, b: string) => timingSafeEqual(hash(a), hash(b));

export const codeCookie = "session";
export const isLoginCode = (value: string | null | undefined) => matches(value ?? "", loginCode);
export const isCodeSession = (value: string | null | undefined) => matches(value ?? "", session);

export const requireCode = defineMiddleware(async (c, next) => {
    if (isLoginCode(c.req.query("code"))) {
        setCookie(c, codeCookie, session, { httpOnly: true, secure: true, sameSite: "Lax", maxAge: 60 * 60 * 24 });
        return c.redirect(c.req.path);
    }

    if (isCodeSession(getCookie(c, codeCookie))) return next();

    return c.text("Unauthorized", 401);
});
