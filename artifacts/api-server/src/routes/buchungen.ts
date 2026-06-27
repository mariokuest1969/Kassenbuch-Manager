import { Router } from "express";
import { db } from "@workspace/db";
import { buchungenTable, kategorienTable } from "@workspace/db";
import { eq, desc, and, gte, lte, ilike, sql } from "drizzle-orm";
import {
  ListBuchungenQueryParams,
  CreateBuchungBody,
  GetBuchungParams,
  UpdateBuchungParams,
  UpdateBuchungBody,
  DeleteBuchungParams,
  GetLetzteBuchungenQueryParams,
} from "@workspace/api-zod";

const router = Router();

const withKategorie = async (buchungId: number) => {
  const rows = await db
    .select({
      id: buchungenTable.id,
      datum: buchungenTable.datum,
      beschreibung: buchungenTable.beschreibung,
      betrag: buchungenTable.betrag,
      typ: buchungenTable.typ,
      kategorieId: buchungenTable.kategorieId,
      kategorieName: kategorienTable.name,
      kategoriefarbe: kategorienTable.farbe,
      buchungskonto: buchungenTable.buchungskonto,
      notiz: buchungenTable.notiz,
      erstelltAm: buchungenTable.erstelltAm,
    })
    .from(buchungenTable)
    .leftJoin(kategorienTable, eq(buchungenTable.kategorieId, kategorienTable.id))
    .where(eq(buchungenTable.id, buchungId));
  return rows[0] ?? null;
};

router.get("/letzte", async (req, res) => {
  const query = GetLetzteBuchungenQueryParams.parse(req.query);
  const limit = query.limit ?? 10;

  const rows = await db
    .select({
      id: buchungenTable.id,
      datum: buchungenTable.datum,
      beschreibung: buchungenTable.beschreibung,
      betrag: buchungenTable.betrag,
      typ: buchungenTable.typ,
      kategorieId: buchungenTable.kategorieId,
      kategorieName: kategorienTable.name,
      kategoriefarbe: kategorienTable.farbe,
      buchungskonto: buchungenTable.buchungskonto,
      notiz: buchungenTable.notiz,
      erstelltAm: buchungenTable.erstelltAm,
    })
    .from(buchungenTable)
    .leftJoin(kategorienTable, eq(buchungenTable.kategorieId, kategorienTable.id))
    .orderBy(desc(buchungenTable.datum), desc(buchungenTable.erstelltAm))
    .limit(limit);

  res.json(rows.map((r) => ({ ...r, betrag: Number(r.betrag) })));
});

router.get("/", async (req, res) => {
  const query = ListBuchungenQueryParams.parse(req.query);
  const conditions = [];

  if (query.typ) conditions.push(eq(buchungenTable.typ, query.typ as "einnahme" | "ausgabe"));
  if (query.kategorieId != null) conditions.push(eq(buchungenTable.kategorieId, query.kategorieId));
  if (query.von) conditions.push(gte(buchungenTable.datum, query.von));
  if (query.bis) conditions.push(lte(buchungenTable.datum, query.bis));
  if (query.suche) conditions.push(ilike(buchungenTable.beschreibung, `%${query.suche}%`));

  const rows = await db
    .select({
      id: buchungenTable.id,
      datum: buchungenTable.datum,
      beschreibung: buchungenTable.beschreibung,
      betrag: buchungenTable.betrag,
      typ: buchungenTable.typ,
      kategorieId: buchungenTable.kategorieId,
      kategorieName: kategorienTable.name,
      kategoriefarbe: kategorienTable.farbe,
      buchungskonto: buchungenTable.buchungskonto,
      notiz: buchungenTable.notiz,
      erstelltAm: buchungenTable.erstelltAm,
    })
    .from(buchungenTable)
    .leftJoin(kategorienTable, eq(buchungenTable.kategorieId, kategorienTable.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(buchungenTable.datum), desc(buchungenTable.erstelltAm));

  res.json(rows.map((r) => ({ ...r, betrag: Number(r.betrag) })));
});

router.post("/", async (req, res) => {
  const body = CreateBuchungBody.parse(req.body);
  const [inserted] = await db
    .insert(buchungenTable)
    .values({
      datum: typeof body.datum === "string" ? body.datum : (body.datum as unknown as Date).toISOString().slice(0, 10),
      beschreibung: body.beschreibung,
      betrag: String(body.betrag),
      typ: body.typ as "einnahme" | "ausgabe",
      kategorieId: body.kategorieId ?? null,
      buchungskonto: body.buchungskonto ?? null,
      notiz: body.notiz ?? null,
    })
    .returning({ id: buchungenTable.id });

  const result = await withKategorie(inserted.id);
  res.status(201).json({ ...result, betrag: Number(result!.betrag) });
});

router.get("/:id", async (req, res): Promise<void> => {
  const { id } = GetBuchungParams.parse({ id: Number(req.params.id) });
  const result = await withKategorie(id);
  if (!result) {
    res.status(404).json({ error: "Buchung nicht gefunden" });
    return;
  }
  res.json({ ...result, betrag: Number(result.betrag) });
});

router.patch("/:id", async (req, res): Promise<void> => {
  const { id } = UpdateBuchungParams.parse({ id: Number(req.params.id) });
  const body = UpdateBuchungBody.parse(req.body);

  const updates: Record<string, unknown> = {};
  if (body.datum !== undefined) updates.datum = typeof body.datum === "string" ? body.datum : (body.datum as unknown as Date).toISOString().slice(0, 10);
  if (body.beschreibung !== undefined) updates.beschreibung = body.beschreibung;
  if (body.betrag !== undefined) updates.betrag = String(body.betrag);
  if (body.typ !== undefined) updates.typ = body.typ;
  if (body.kategorieId !== undefined) updates.kategorieId = body.kategorieId;
  if (body.buchungskonto !== undefined) updates.buchungskonto = body.buchungskonto;
  if (body.notiz !== undefined) updates.notiz = body.notiz;

  await db.update(buchungenTable).set(updates).where(eq(buchungenTable.id, id));
  const result = await withKategorie(id);
  if (!result) {
    res.status(404).json({ error: "Buchung nicht gefunden" });
    return;
  }
  res.json({ ...result, betrag: Number(result.betrag) });
});

router.delete("/:id", async (req, res) => {
  const { id } = DeleteBuchungParams.parse({ id: Number(req.params.id) });
  await db.delete(buchungenTable).where(eq(buchungenTable.id, id));
  res.status(204).send();
});

export default router;
