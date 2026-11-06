import { uuidv7 } from "@repo/service-kit";
import { uuid } from "drizzle-orm/pg-core";

export { processedEvents } from "@repo/service-kit";

export const id = () =>
  uuid("id")
    .primaryKey()
    .$defaultFn(() => uuidv7());
