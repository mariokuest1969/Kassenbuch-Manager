import { Router } from "express";
import { db } from "@workspace/db";
import { kategorienTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  CreateKategorieBody,
  DeleteKategorieParams,
} from "@workspace/api-zod";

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

router.delete("/:id", async (req, res) => {
  const { id } = DeleteKategorieParams.parse({ id: Number(req.params.id) });
  await db.delete(kategorienTable).where(eq(kategorienTable.id, id));
  res.status(204).send();
});

export default router;
