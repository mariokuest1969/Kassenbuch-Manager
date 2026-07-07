import { Router } from "express";
import { db, einstellungenTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

// GET /einstellungen — alle Einstellungen als flaches Objekt
router.get("/", async (_req, res) => {
  const rows = await db.select().from(einstellungenTable);
  const result: Record<string, string> = {};
  for (const row of rows) result[row.schluessel] = row.wert;
  res.json(result);
});

// PATCH /einstellungen — mehrere Schlüssel setzen/überschreiben
router.patch("/", async (req, res) => {
  const updates = req.body as Record<string, string>;
  if (typeof updates !== "object" || Array.isArray(updates)) {
    res.status(400).json({ error: "Body muss ein Objekt sein" });
    return;
  }
  for (const [schluessel, wert] of Object.entries(updates)) {
    if (typeof wert !== "string") continue;
    await db
      .insert(einstellungenTable)
      .values({ schluessel, wert })
      .onConflictDoUpdate({ target: einstellungenTable.schluessel, set: { wert } });
  }
  res.json({ ok: true });
});

export default router;
