import { Router } from "express";
import { db } from "@workspace/db";
import { kategorienTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  CreateKategorieBody,
  DeleteKategorieParams,
} from "@workspace/api-zod";

const UpdateKategorieBody = CreateKategorieBody;

const router = Router();

router.get("/", async (_req, res) => {
  const rows = await db.select().from(kategorienTable).orderBy(kategorienTable.name);
  res.json(rows);
});

router.post("/", async (req, res) => {
  const body = CreateKategorieBody.parse(req.body);
  const [inserted] = await db
    .insert(kategorienTable)
    .values({
      name: body.name,
      typ: body.typ as "einnahme" | "ausgabe" | "beide",
      farbe: body.farbe,
    })
    .returning();
  res.status(201).json(inserted);
});

router.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const body = UpdateKategorieBody.parse(req.body);
  const [updated] = await db
    .update(kategorienTable)
    .set({ name: body.name, typ: body.typ as "einnahme" | "ausgabe" | "beide", farbe: body.farbe })
    .where(eq(kategorienTable.id, id))
    .returning();
  if (!updated) { res.status(404).json({ error: "Nicht gefunden" }); return; }
  res.json(updated);
});

router.delete("/:id", async (req, res) => {
  const { id } = DeleteKategorieParams.parse({ id: Number(req.params.id) });
  await db.delete(kategorienTable).where(eq(kategorienTable.id, id));
  res.status(204).send();
});

export default router;
