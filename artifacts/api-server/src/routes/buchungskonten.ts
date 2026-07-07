import { Router } from "express";
import { db } from "@workspace/db";
import { buchungskontenTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { CreateBuchungskontoBody, DeleteBuchungskontoParams } from "@workspace/api-zod";

const UpdateBuchungskontoBody = CreateBuchungskontoBody;

const router = Router();

router.get("/", async (_req, res) => {
  const rows = await db.select().from(buchungskontenTable).orderBy(buchungskontenTable.nummer);
  res.json(rows);
});

router.post("/", async (req, res) => {
  const body = CreateBuchungskontoBody.parse(req.body);
  const [inserted] = await db.insert(buchungskontenTable).values({
    nummer: body.nummer,
    bezeichnung: body.bezeichnung,
  }).returning();
  res.status(201).json(inserted);
});

router.patch("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const body = UpdateBuchungskontoBody.parse(req.body);
  const [updated] = await db
    .update(buchungskontenTable)
    .set({ nummer: body.nummer, bezeichnung: body.bezeichnung })
    .where(eq(buchungskontenTable.id, id))
    .returning();
  if (!updated) { res.status(404).json({ error: "Nicht gefunden" }); return; }
  res.json(updated);
});

router.delete("/:id", async (req, res) => {
  const { id } = DeleteBuchungskontoParams.parse({ id: Number(req.params.id) });
  await db.delete(buchungskontenTable).where(eq(buchungskontenTable.id, id));
  res.status(204).send();
});

export default router;
