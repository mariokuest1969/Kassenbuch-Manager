import { Router } from "express";
import { db } from "@workspace/db";
import { buchungenTable, kategorienTable, buchungskontenTable } from "@workspace/db";
import { eq, desc, and, gte, lte, ilike, inArray } from "drizzle-orm";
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

const selectedFields = {
  id: buchungenTable.id,
  datum: buchungenTable.datum,
  beschreibung: buchungenTable.beschreibung,
  betrag: buchungenTable.betrag,
  typ: buchungenTable.typ,
  kategorieId: buchungenTable.kategorieId,
  kategorieName: kategorienTable.name,
  kategoriefarbe: kategorienTable.farbe,
  buchungskontoId: buchungenTable.buchungskontoId,
  buchungskontoNummer: buchungskontenTable.nummer,
  buchungskontoBezeichnung: buchungskontenTable.bezeichnung,
  notiz: buchungenTable.notiz,
  pdfPfad: buchungenTable.pdfPfad,
  importBatch: buchungenTable.importBatch,
  erstelltAm: buchungenTable.erstelltAm,
};

const withJoins = () =>
  db
    .select(selectedFields)
    .from(buchungenTable)
    .leftJoin(kategorienTable, eq(buchungenTable.kategorieId, kategorienTable.id))
    .leftJoin(buchungskontenTable, eq(buchungenTable.buchungskontoId, buchungskontenTable.id));

const toResponse = (r: typeof selectedFields & { betrag: string }) => ({
  ...r,
  betrag: Number(r.betrag),
});

const withKategorie = async (buchungId: number) => {
  const rows = await withJoins().where(eq(buchungenTable.id, buchungId));
  return rows[0] ?? null;
};

router.delete("/batch/:importBatch", async (req, res) => {
  const importBatch = req.params.importBatch;
  const deleted = await db
    .delete(buchungenTable)
    .where(eq(buchungenTable.importBatch, importBatch))
    .returning({ id: buchungenTable.id });
  res.json({ deleted: deleted.length });
});

router.delete("/bulk", async (req, res) => {
  const ids: unknown = req.body?.ids;
  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: "ids erforderlich" });
    return;
  }
  const numIds = ids.map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (numIds.length === 0) {
    res.status(400).json({ error: "Keine gültigen IDs" });
    return;
  }
  await db.delete(buchungenTable).where(inArray(buchungenTable.id, numIds));
  res.json({ deleted: numIds.length });
});

router.patch("/bulk", async (req, res) => {
  const { ids, updates } = req.body as {
    ids: unknown;
    updates: {
      kategorieId?: number | null;
      buchungskontoId?: number | null;
      typ?: "einnahme" | "ausgabe";
    };
  };
  if (!Array.isArray(ids) || ids.length === 0) {
    res.status(400).json({ error: "ids erforderlich" });
    return;
  }
  const numIds = (ids as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (numIds.length === 0) {
    res.status(400).json({ error: "Keine gültigen IDs" });
    return;
  }
  const patch: Record<string, unknown> = {};
  if (updates?.kategorieId !== undefined) patch.kategorieId = updates.kategorieId;
  if (updates?.buchungskontoId !== undefined) patch.buchungskontoId = updates.buchungskontoId;
  if (updates?.typ !== undefined) patch.typ = updates.typ;
  if (Object.keys(patch).length === 0) {
    res.status(400).json({ error: "Keine Felder zum Aktualisieren" });
    return;
  }
  await db.update(buchungenTable).set(patch).where(inArray(buchungenTable.id, numIds));
  res.json({ updated: numIds.length });
});

router.get("/letzte", async (req, res) => {
  const query = GetLetzteBuchungenQueryParams.parse(req.query);
  const limit = query.limit ?? 10;
  const rows = await withJoins()
    .orderBy(desc(buchungenTable.datum), desc(buchungenTable.typ), desc(buchungenTable.erstelltAm))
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

  const rows = await withJoins()
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(buchungenTable.datum), desc(buchungenTable.typ), desc(buchungenTable.erstelltAm));
  res.json(rows.map((r) => ({ ...r, betrag: Number(r.betrag) })));
});

router.post("/", async (req, res) => {
  const body = CreateBuchungBody.parse(req.body);
  const datum = typeof body.datum === "string" ? body.datum : (body.datum as unknown as Date).toISOString().slice(0, 10);
  const [inserted] = await db
    .insert(buchungenTable)
    .values({
      datum,
      beschreibung: body.beschreibung,
      betrag: String(body.betrag),
      typ: body.typ as "einnahme" | "ausgabe",
      kategorieId: body.kategorieId ?? null,
      buchungskontoId: body.buchungskontoId ?? null,
      notiz: body.notiz ?? null,
      pdfPfad: body.pdfPfad ?? null,
      importBatch: body.importBatch ?? null,
    })
    .returning({ id: buchungenTable.id });

  const result = await withKategorie(inserted.id);
  res.status(201).json({ ...result, betrag: Number(result!.betrag) });
});

router.get("/:id", async (req, res): Promise<void> => {
  const { id } = GetBuchungParams.parse({ id: Number(req.params.id) });
  const result = await withKategorie(id);
  if (!result) { res.status(404).json({ error: "Buchung nicht gefunden" }); return; }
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
  if (body.buchungskontoId !== undefined) updates.buchungskontoId = body.buchungskontoId;
  if (body.notiz !== undefined) updates.notiz = body.notiz;
  if (body.pdfPfad !== undefined) updates.pdfPfad = body.pdfPfad;

  await db.update(buchungenTable).set(updates).where(eq(buchungenTable.id, id));
  const result = await withKategorie(id);
  if (!result) { res.status(404).json({ error: "Buchung nicht gefunden" }); return; }
  res.json({ ...result, betrag: Number(result.betrag) });
});

router.delete("/:id", async (req, res) => {
  const { id } = DeleteBuchungParams.parse({ id: Number(req.params.id) });
  await db.delete(buchungenTable).where(eq(buchungenTable.id, id));
  res.status(204).send();
});

export default router;
