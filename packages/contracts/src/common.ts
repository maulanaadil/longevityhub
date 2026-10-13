import { z } from "zod";

export const Id = z.uuid();
export type Id = z.infer<typeof Id>;

/** Calendar date in the hub's local time, `YYYY-MM-DD`. */
export const LocalDate = z.iso.date();

export const Timestamp = z.iso.datetime({ offset: true });

export const PaginationQuery = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuery>;

export const paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  });

export const IdParam = z.object({ id: Id });
