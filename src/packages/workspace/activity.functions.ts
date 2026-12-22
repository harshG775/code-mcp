import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSession } from "#/packages/auth/require-session";
import { listToolCalls } from "./audit";

/** Recent tool calls, newest first. Pass a workspace id to see one project only. */
export const getActivity = createServerFn({ method: "GET" })
    .validator(z.object({ workspaceId: z.string().optional() }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        return listToolCalls(user.id, data.workspaceId ?? null);
    });
