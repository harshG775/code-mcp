import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { Hono } from "hono";
import { getCookie } from "hono/cookie";
import type { Auth } from "./auth";
import { codeCookie, isCodeSession } from "./code-login";
import { consentPage, signInPage } from "./pages";

export function oauthRoutes(auth: Auth) {
    return new Hono()
        .all("/api/auth/*", (c) => auth.handler(c.req.raw))
        .all("/.well-known/*", (c) => auth.handler(c.req.raw))
        .on("GET", ["/sign-in", "/consent"], async (c, next) => {
            c.header("X-Frame-Options", "DENY");
            await next();
        })
        .get("/sign-in", (c) => c.html(signInPage(isCodeSession(getCookie(c, codeCookie)))))
        .get("/consent", async (c) => {
            const params = new URL(c.req.url).searchParams;
            const signed = new Set(["sig", "ba_param", ...params.getAll("ba_param")]);
            const query = new URLSearchParams([...params].filter(([key]) => signed.has(key)));
            const { secret } = await auth.$context;

            if (!(await verifyOAuthQueryParams(query.toString(), secret as string))) {
                return c.text("This sign-in request is invalid or expired", 400);
            }

            return c.html(
                consentPage({
                    clientId: query.get("client_id") ?? "",
                    redirectUri: query.get("redirect_uri") ?? "",
                    scopes: query.get("scope")?.split(" ") ?? [],
                }),
            );
        });
}
