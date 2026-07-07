import { Router } from "express";

const router = Router();

const SUMUP_API = "https://api.sumup.com/v0.1";
const FETCH_TIMEOUT_MS = 15_000;

async function sumupFetch(path: string): Promise<Response> {
  const key = process.env.SUMUP_API_KEY;
  if (!key) throw new Error("SUMUP_API_KEY nicht konfiguriert");

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const resp = await fetch(`${SUMUP_API}${path}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: controller.signal,
    });
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

// GET /sumup/transactions?von=2026-06-01&bis=2026-06-30
router.get("/transactions", async (req, res) => {
  const { von, bis } = req.query as Record<string, string>;

  if (!von || !bis) {
    res.status(400).json({ error: "von und bis sind erforderlich (YYYY-MM-DD)" });
    return;
  }

  try {
    const startTs = new Date(`${von}T00:00:00.000Z`).toISOString();
    const endTs   = new Date(`${bis}T23:59:59.999Z`).toISOString();

    const url = `/me/transactions/history?limit=100&order=descending&oldest_time=${encodeURIComponent(startTs)}&newest_time=${encodeURIComponent(endTs)}`;

    const resp = await sumupFetch(url);

    if (!resp.ok) {
      const errText = await resp.text().catch(() => "");
      req.log.error({ status: resp.status, errText }, "SumUp API error");
      res.status(502).json({ error: `SumUp-Fehler: ${resp.status}` });
      return;
    }

    const data = await resp.json() as {
      items?: Array<{
        amount: number;
        timestamp: string;
        status: string;
        type: string;
        card_type?: string;
        refunded_amount?: number;
      }>;
    };

    const items = data.items ?? [];

    // Aggregate by date, only SUCCESSFUL PAYMENTs
    const byDate: Record<string, { date: string; total: number; count: number; cardTypes: Record<string, number> }> = {};

    for (const tx of items) {
      if (tx.type !== "PAYMENT" || tx.status !== "SUCCESSFUL") continue;
      const net = (tx.amount ?? 0) - (tx.refunded_amount ?? 0);
      if (net <= 0) continue;

      const date = tx.timestamp.slice(0, 10);
      if (!byDate[date]) byDate[date] = { date, total: 0, count: 0, cardTypes: {} };

      byDate[date].total += net;
      byDate[date].count += 1;
      const ct = tx.card_type ?? "Unbekannt";
      byDate[date].cardTypes[ct] = (byDate[date].cardTypes[ct] ?? 0) + 1;
    }

    const tage = Object.values(byDate)
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({ ...d, total: Math.round(d.total * 100) / 100 }));

    res.json({
      tage,
      gesamt: Math.round(tage.reduce((s, d) => s + d.total, 0) * 100) / 100,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      req.log.error({ err }, "SumUp API timeout");
      res.status(504).json({ error: "SumUp-API antwortet nicht (Timeout). Bitte erneut versuchen." });
    } else {
      req.log.error({ err }, "SumUp transactions error");
      res.status(500).json({ error: "Interner Fehler beim Abrufen der SumUp-Daten" });
    }
  }
});

// GET /sumup/status — test connection and return merchant info
router.get("/status", async (req, res) => {
  try {
    const resp = await sumupFetch("/me");
    if (!resp.ok) {
      res.json({ ok: false, error: `HTTP ${resp.status}` });
      return;
    }
    const data = await resp.json() as {
      account?: { username?: string };
      personal_profile?: { first_name?: string; last_name?: string };
      merchant_profile?: { merchant_code?: string };
    };
    res.json({
      ok: true,
      email: data.account?.username ?? null,
      name: [data.personal_profile?.first_name, data.personal_profile?.last_name].filter(Boolean).join(" ") || null,
      merchantCode: data.merchant_profile?.merchant_code ?? null,
    });
  } catch (err: any) {
    if (err?.name === "AbortError") {
      res.json({ ok: false, error: "Timeout — SumUp antwortet nicht" });
    } else {
      req.log.error({ err }, "SumUp status error");
      res.json({ ok: false, error: "Verbindungsfehler" });
    }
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
