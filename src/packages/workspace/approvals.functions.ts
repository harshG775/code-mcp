import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSession } from "#/packages/auth/require-session";
import { decideApproval, listPendingApprovals, requiresBashApproval, setRequireBashApproval } from "./approvals";

export const getApprovalState = createServerFn({ method: "GET" }).handler(async () => {
    const { user } = await requireSession();
    return { required: await requiresBashApproval(user.id), pending: listPendingApprovals(user.id) };
});

export const answerApproval = createServerFn({ method: "POST" })
    .validator(z.object({ id: z.string(), approved: z.boolean() }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        decideApproval(user.id, data.id, data.approved);
    });

export const setBashApproval = createServerFn({ method: "POST" })
    .validator(z.object({ required: z.boolean() }))
    .handler(async ({ data }) => {
        const { user } = await requireSession();
        await setRequireBashApproval(user.id, data.required);
    });
