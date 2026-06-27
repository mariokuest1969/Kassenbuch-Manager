import { Router } from "express";
import { db } from "@workspace/db";
import { buchungstexteTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { CreateBuchungstextBody, DeleteBuchungstextParams } from "@workspace/api-zod";

const router = Router();

router.get("/", async (_req, res) => {
  const rows = await db.select().from(buchungstexteTable).orderBy(buchungstexteTable.text);
  res.json(rows);
});

router.post("/", async (req, res) => {
  const body = CreateBuchungstextBody.parse(req.body);
  const [inserted] = await db
    .insert(buchungstexteTable)
    .values({ text: body.text })
    .onConflictDoNothing()
    .returning();
  res.status(201).json(inserted ?? null);
});

router.delete("/:id", async (req, res) => {
  const { id } = DeleteBuchungstextParams.parse({ id: Number(req.params.id) });
  await db.delete(buchungstexteTable).where(eq(buchungstexteTable.id, id));
  res.status(204).send();
});

export default router;
