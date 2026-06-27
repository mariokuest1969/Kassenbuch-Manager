import { Router } from "express";
import { db } from "@workspace/db";
import { buchungskontenTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { CreateBuchungskontoBody, DeleteBuchungskontoParams } from "@workspace/api-zod";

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

router.delete("/:id", async (req, res) => {
  const { id } = DeleteBuchungskontoParams.parse({ id: Number(req.params.id) });
  await db.delete(buchungskontenTable).where(eq(buchungskontenTable.id, id));
  res.status(204).send();
});

export default router;
