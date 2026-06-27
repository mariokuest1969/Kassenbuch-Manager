import { pgTable, serial, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const kategorienTable = pgTable("kategorien", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  typ: text("typ").notNull().$type<"einnahme" | "ausgabe" | "beide">(),
  farbe: text("farbe").notNull(),
});

export const insertKategorieSchema = createInsertSchema(kategorienTable).omit({ id: true });
export type InsertKategorie = z.infer<typeof insertKategorieSchema>;
export type Kategorie = typeof kategorienTable.$inferSelect;
