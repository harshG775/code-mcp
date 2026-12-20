import { db } from "#/packages/db";
import { user } from "#/packages/db/schema";

export async function hasOwner() {
    return (await db.$count(user)) > 0;
}
