import type { AppType } from "@remote-harness/server/app";
import { hc } from "hono/client";

/** The server's API, typed from its routes. */
export const api = hc<AppType>("/");
