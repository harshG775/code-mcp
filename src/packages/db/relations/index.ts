import { defineRelations } from "drizzle-orm";

import * as schema from "#/packages/db/schema";

export const relations = defineRelations(schema, () => ({}));
