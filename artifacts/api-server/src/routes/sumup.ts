import { Router } from "express";

const router = Router();

const SUMUP_API = "https://api.sumup.com/v0.1";

async function sumupFetch(path: string): Promise<Response> {
  const key = process.env.SUMUP_API_KEY;
  if (!key) throw new Error("SUMUP_API_KEY nicht konfiguriert");
  return fetch(`${SUMUP_API}${path}`, {
    headers: { Authorization: `Bearer ${key}` },
  });
}

// GET /sumup/transactions?von=2026-06-01&bis=2026-06-30
// Returns daily aggregated totals of SUCCESSFUL card payments
router.get("/transactions", async (req, res) => {
  const { von, bis } = req.query as Record<string, string>;

  if (!von || !bis) {
    res.status(400).json({ error: "von und bis sind erforderlich (YYYY-MM-DD)" });
    return;
  }

  try {
    const startTs = new Date(`${von}T00:00:00.000Z`).toISOString();
    const endTs   = new Date(`${bis}T23:59:59.999Z`).toISOString();

    // Paginate through all transactions in the date range
    const allItems: Array<{
      amount: number;
      timestamp: string;
      status: string;
      type: string;
      card_type?: string;
      refunded_amount?: number;
    }> = [];

    let nextId: string | null = null;
    const limit = 100;

    do {
      let url = `/me/transactions/history?limit=${limit}&order=descending&oldest_time=${startTs}&newest_time=${endTs}&statuses[]=SUCCESSFUL`;
      if (nextId) url += `&older_than=${nextId}`;

      const resp = await sumupFetch(url);
      if (!resp.ok) {
        const errText = await resp.text();
        req.log.error({ status: resp.status, errText }, "SumUp API error");
        res.status(502).json({ error: `SumUp-Fehler: ${resp.status}` });
        return;
      }

      const data = await resp.json() as { items: typeof allItems; links?: { next?: string } };
      const items = data.items ?? [];
      allItems.push(...items);

      // SumUp pagination: if we got a full page, use last item id as cursor
      if (items.length === limit) {
        nextId = items[items.length - 1].timestamp;
      } else {
        nextId = null;
      }
    } while (nextId);

    // Aggregate by date (local date from timestamp)
    const byDate: Record<string, { date: string; total: number; count: number; cardTypes: Record<string, number> }> = {};

    for (const tx of allItems) {
      if (tx.type !== "PAYMENT" || tx.status !== "SUCCESSFUL") continue;
      const net = (tx.amount ?? 0) - (tx.refunded_amount ?? 0);
      if (net <= 0) continue;

      // Use UTC date (SumUp timestamps are UTC)
      const date = tx.timestamp.slice(0, 10);

      if (!byDate[date]) {
        byDate[date] = { date, total: 0, count: 0, cardTypes: {} };
      }
      byDate[date].total += net;
      byDate[date].count += 1;
      const ct = tx.card_type ?? "Unbekannt";
      byDate[date].cardTypes[ct] = (byDate[date].cardTypes[ct] ?? 0) + 1;
    }

    const tage = Object.values(byDate)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({ ...d, total: Math.round(d.total * 100) / 100 }));

    res.json({ tage, gesamt: Math.round(tage.reduce((s, d) => s + d.total, 0) * 100) / 100 });
  } catch (err) {
    req.log.error({ err }, "SumUp transactions error");
    res.status(500).json({ error: "Interner Fehler beim Abrufen der SumUp-Daten" });
  }
});

// POST /sumup/import — import selected daily totals as Buchungen
router.post("/import", async (req, res) => {
  const { tage, kategorieId, buchungskontoId, importBatch } = req.body as {
    tage: Array<{ date: string; total: number; count: number }>;
    kategorieId?: number | null;
    buchungskontoId?: number | null;
    importBatch?: string;
  };

  if (!Array.isArray(tage) || tage.length === 0) {
    res.status(400).json({ error: "tage erforderlich" });
    return;
  }

  const { db } = await import("@workspace/db");
  const { buchungenTable } = await import("@workspace/db");

  const inserted: number[] = [];
  for (const tag of tage) {
    const [row] = await db
      .insert(buchungenTable)
      .values({
        datum: tag.date,
        beschreibung: `SumUp Kartenumsatz`,
        betrag: tag.total.toFixed(2),
        typ: "einnahme",
        kategorieId: kategorieId ?? null,
        buchungskontoId: buchungskontoId ?? null,
        notiz: `${tag.count} Transaktion(en)`,
        importBatch: importBatch ?? null,
      })
      .returning({ id: buchungenTable.id });
    inserted.push(row.id);
  }

  res.status(201).json({ imported: inserted.length, ids: inserted });
});

export default router;
