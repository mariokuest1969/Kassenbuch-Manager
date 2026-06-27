import { pgTable, serial, text, date, numeric, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { kategorienTable } from "./kategorien";
import { buchungskontenTable } from "./buchungskonten";

export const buchungenTable = pgTable("buchungen", {
  id: serial("id").primaryKey(),
  datum: date("datum").notNull(),
  beschreibung: text("beschreibung").notNull(),
  betrag: numeric("betrag", { precision: 12, scale: 2 }).notNull(),
  typ: text("typ").notNull().$type<"einnahme" | "ausgabe">(),
  kategorieId: integer("kategorie_id").references(() => kategorienTable.id, { onDelete: "set null" }),
  buchungskontoId: integer("buchungskonto_id").references(() => buchungskontenTable.id, { onDelete: "set null" }),
  notiz: text("notiz"),
  pdfPfad: text("pdf_pfad"),
  importBatch: text("import_batch"),
  erstelltAm: timestamp("erstellt_am").defaultNow().notNull(),
});

export const insertBuchungSchema = createInsertSchema(buchungenTable).omit({ id: true, erstelltAm: true });
export type InsertBuchung = z.infer<typeof insertBuchungSchema>;
export type Buchung = typeof buchungenTable.$inferSelect;
