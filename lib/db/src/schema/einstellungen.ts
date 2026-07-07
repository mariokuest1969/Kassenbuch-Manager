import { pgTable, text } from "drizzle-orm/pg-core";

export const einstellungenTable = pgTable("einstellungen", {
  schluessel: text("schluessel").primaryKey(),
  wert: text("wert").notNull(),
});

export type Einstellung = typeof einstellungenTable.$inferSelect;
