import { Router } from "express";
import { db } from "@workspace/db";
import { buchungenTable } from "@workspace/db";
import { eq, sql, count } from "drizzle-orm";

const router = Router();

router.get("/", async (_req, res) => {
  const [einnahmen] = await db
    .select({ summe: sql<string>`COALESCE(SUM(betrag), 0)` })
    .from(buchungenTable)
    .where(eq(buchungenTable.typ, "einnahme"));

  const [ausgaben] = await db
    .select({ summe: sql<string>`COALESCE(SUM(betrag), 0)` })
    .from(buchungenTable)
    .where(eq(buchungenTable.typ, "ausgabe"));

  const [anzahl] = await db.select({ count: count() }).from(buchungenTable);

  const gesamtEinnahmen = Number(einnahmen.summe);
  const gesamtAusgaben = Number(ausgaben.summe);

  res.json({
    saldo: gesamtEinnahmen - gesamtAusgaben,
    gesamtEinnahmen,
    gesamtAusgaben,
    anzahlBuchungen: anzahl.count,
  });
});

export default router;
