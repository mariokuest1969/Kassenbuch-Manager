import { Router } from "express";
import { db } from "@workspace/db";
import { buchungenTable, kategorienTable } from "@workspace/db";
import { eq, sql, and } from "drizzle-orm";
import { GetStatistikQueryParams } from "@workspace/api-zod";

const router = Router();

router.get("/", async (req, res) => {
  const query = GetStatistikQueryParams.parse(req.query);
  const now = new Date();
  const jahr = query.jahr ?? now.getFullYear();

  const conditions = [
    sql`EXTRACT(YEAR FROM ${buchungenTable.datum}::date) = ${jahr}`,
  ];
  if (query.monat != null) {
    conditions.push(sql`EXTRACT(MONTH FROM ${buchungenTable.datum}::date) = ${query.monat}`);
  }

  const whereClause = and(...conditions);

  const [einnahmenRow] = await db
    .select({ summe: sql<string>`COALESCE(SUM(betrag), 0)` })
    .from(buchungenTable)
    .where(and(whereClause, eq(buchungenTable.typ, "einnahme")));

  const [ausgabenRow] = await db
    .select({ summe: sql<string>`COALESCE(SUM(betrag), 0)` })
    .from(buchungenTable)
    .where(and(whereClause, eq(buchungenTable.typ, "ausgabe")));

  const einnahmen = Number(einnahmenRow.summe);
  const ausgaben = Number(ausgabenRow.summe);

  const monatsRows = await db
    .select({
      monat: sql<string>`TO_CHAR(${buchungenTable.datum}::date, 'YYYY-MM')`,
      einnahmen: sql<string>`COALESCE(SUM(CASE WHEN typ = 'einnahme' THEN betrag ELSE 0 END), 0)`,
      ausgaben: sql<string>`COALESCE(SUM(CASE WHEN typ = 'ausgabe' THEN betrag ELSE 0 END), 0)`,
    })
    .from(buchungenTable)
    .where(whereClause)
    .groupBy(sql`TO_CHAR(${buchungenTable.datum}::date, 'YYYY-MM')`)
    .orderBy(sql`TO_CHAR(${buchungenTable.datum}::date, 'YYYY-MM')`);

  const monatsuebersicht = monatsRows.map((r) => ({
    monat: r.monat,
    einnahmen: Number(r.einnahmen),
    ausgaben: Number(r.ausgaben),
    saldo: Number(r.einnahmen) - Number(r.ausgaben),
  }));

  const kategorieRows = await db
    .select({
      kategorieId: buchungenTable.kategorieId,
      kategorieName: sql<string>`COALESCE(${kategorienTable.name}, 'Ohne Kategorie')`,
      farbe: sql<string>`COALESCE(${kategorienTable.farbe}, '#94a3b8')`,
      betrag: sql<string>`SUM(${buchungenTable.betrag})`,
      anzahl: sql<number>`COUNT(*)`,
    })
    .from(buchungenTable)
    .leftJoin(kategorienTable, eq(buchungenTable.kategorieId, kategorienTable.id))
    .where(whereClause)
    .groupBy(buchungenTable.kategorieId, kategorienTable.name, kategorienTable.farbe)
    .orderBy(sql`SUM(${buchungenTable.betrag}) DESC`)
    .limit(10);

  const topKategorien = kategorieRows.map((r) => ({
    kategorieId: r.kategorieId,
    kategorieName: r.kategorieName,
    farbe: r.farbe,
    betrag: Number(r.betrag),
    anzahl: Number(r.anzahl),
  }));

  res.json({
    einnahmen,
    ausgaben,
    saldo: einnahmen - ausgaben,
    monatsuebersicht,
    topKategorien,
  });
});

export default router;
