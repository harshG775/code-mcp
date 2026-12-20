import { APIError, betterAuth } from "better-auth";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "#/packages/db";
import * as schema from "#/packages/db/schema/index";
import { env } from "#/env";
import { hasOwner } from "#/packages/auth/owner";

export const auth = betterAuth({
    baseURL: env.SERVER_URL,
    database: drizzleAdapter(db, {
        provider: "sqlite",
        schema: schema,
    }),
    plugins: [tanstackStartCookies()],
    emailAndPassword: { enabled: true },
    databaseHooks: {
        user: {
            create: {
                before: async (user) => {
                    if (await hasOwner()) {
                        throw new APIError("FORBIDDEN", {
                            message: "Sign-up is closed: an owner account already exists.",
                        });
                    }
                    return { data: user };
                },
            },
        },
    },
});
