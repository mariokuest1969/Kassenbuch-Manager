import { pgTable, serial, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const buchungstexteTable = pgTable("buchungstexte", {
  id: serial("id").primaryKey(),
  text: text("text").notNull().unique(),
});

export const insertBuchungstextSchema = createInsertSchema(buchungstexteTable).omit({ id: true });
export type InsertBuchungstext = z.infer<typeof insertBuchungstextSchema>;
export type Buchungstext = typeof buchungstexteTable.$inferSelect;
