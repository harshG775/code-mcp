import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { codeCookie, isCodeSession, isLoginCode } from "./code-login";

const owner = { email: "owner@self-hosted.invalid", name: "Owner", emailVerified: true };

export const ownerSignIn = () =>
    ({
        id: "owner-sign-in",
        endpoints: {
            signInOwner: createAuthEndpoint(
                "/sign-in/owner",
                {
                    method: "POST",
                    body: z.object({ code: z.string().optional(), oauth_query: z.string().optional() }),
                },
                async (ctx) => {
                    if (!isLoginCode(ctx.body.code) && !isCodeSession(ctx.getCookie(codeCookie))) {
                        throw new APIError("UNAUTHORIZED", { message: "Wrong access code" });
                    }

                    const users = ctx.context.internalAdapter;
                    const found = await users.findUserByEmail(owner.email);
                    const user = found?.user ?? (await users.createUser(owner, { method: "admin" }));
                    const session = await users.createSession(user.id);
                    await setSessionCookie(ctx, { session, user });

                    return ctx.json({ signedIn: true });
                },
            ),
        },
        rateLimit: [{ pathMatcher: (path: string) => path === "/sign-in/owner", window: 60, max: 5 }],
    }) satisfies BetterAuthPlugin;
