import { pgTable, serial, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const buchungskontenTable = pgTable("buchungskonten", {
  id: serial("id").primaryKey(),
  nummer: text("nummer").notNull(),
  bezeichnung: text("bezeichnung").notNull(),
});

export const insertBuchungskontoSchema = createInsertSchema(buchungskontenTable).omit({ id: true });
export type InsertBuchungskonto = z.infer<typeof insertBuchungskontoSchema>;
export type Buchungskonto = typeof buchungskontenTable.$inferSelect;
