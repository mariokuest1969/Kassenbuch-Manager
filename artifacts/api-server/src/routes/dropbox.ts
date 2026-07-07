import { Router } from "express";
import { ReplitConnectors } from "@replit/connectors-sdk";
import { db } from "@workspace/db";
import { buchungenTable } from "@workspace/db";

const router = Router();

// Parse roc.Kasse TXT format:
// Each line is tab-separated and ends with </end>
// Summary lines: roc.Kasse \t summary \t KEY \t VALUE
function parseRocKasse(text: string): Record<string, string> {
  const result: Record<string, string> = {};
  const lines = text.split("\n");
  for (const raw of lines) {
    const line = raw.replace(/<\/end>\s*$/, "").trim();
    const parts = line.split("\t");
    if (parts[0]?.trim() === "roc.Kasse" && parts[1]?.trim() === "summary") {
      const key = parts[2]?.trim();
      const value = parts[3]?.trim();
      if (key && value !== undefined) {
        result[key] = value;
      }
    }
    if (parts[0]?.trim() === "roc.Kasse" && (parts[1]?.trim() === "title1" || parts[1]?.trim() === "title2")) {
      result[parts[1].trim()] = parts[2]?.trim() ?? "";
    }
  }
  return result;
}

// Parse EUR-formatted numbers like "1686,00EUR" or "1686,00"
function parseEur(value: string): number {
  return parseFloat(value.replace("EUR", "").replace(".", "").replace(",", ".")) || 0;
}

// Preview endpoint — parses but does NOT write to DB
router.post("/preview", async (req, res) => {
  const path: unknown = req.body?.path;
  if (typeof path !== "string" || !path.trim()) {
    res.status(400).json({ error: "path is required" });
    return;
  }

  try {
    const connectors = new ReplitConnectors();

    // Step 1: get a temporary download link (avoids content.dropboxapi.com routing issue)
    const linkResp = await connectors.proxy("dropbox", "/2/files/get_temporary_link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path }),
    });

    if (!linkResp.ok) {
      const errText = await linkResp.text();
      res.status(502).json({ error: `Dropbox-Fehler: ${errText}` });
      return;
    }

    const linkData = await linkResp.json() as { link: string };
    if (!linkData.link) {
      res.status(502).json({ error: "Kein Download-Link erhalten" });
      return;
    }

    // Step 2: fetch the actual file from the temporary link directly
    const fileResp = await fetch(linkData.link);
    if (!fileResp.ok) {
      res.status(502).json({ error: `Download fehlgeschlagen: HTTP ${fileResp.status}` });
      return;
    }

    const fileText = await fileResp.text();
    const summary = parseRocKasse(fileText);

    const brutto = parseEur(summary["XAbschlagBrutto"] ?? "0");
    const barbestand = parseEur(summary["XAbschlagCash"] ?? summary["Barbestand"] ?? "0");
    const anzahlBelege = parseInt(summary["CountOfBill"] ?? "0", 10);
    const anzahlGaeste = parseInt(summary["CountOfGuests"] ?? "0", 10);
    const titel = [summary["title1"], summary["title2"]].filter(Boolean).join(" ");

    res.json({
      summary,
      preview: { titel, brutto, barbestand, anzahlBelege, anzahlGaeste },
    });
  } catch (err) {
    req.log.error({ err }, "Dropbox preview error");
    res.status(500).json({ error: "Interner Fehler beim Lesen der Dropbox-Datei" });
  }
});

// Import endpoint — writes Buchung to DB
router.post("/import", async (req, res) => {
  const body = req.body as Record<string, unknown>;
  const { datum, beschreibung, betrag, typ, kategorieId, buchungskontoId, notiz, importBatch } = body;

  if (typeof datum !== "string" || !datum) {
    res.status(400).json({ error: "datum erforderlich" });
    return;
  }
  if (typeof beschreibung !== "string" || !beschreibung) {
    res.status(400).json({ error: "beschreibung erforderlich" });
    return;
  }
  if (typeof betrag !== "number" || betrag <= 0) {
    res.status(400).json({ error: "betrag muss > 0 sein" });
    return;
  }
  if (typ !== "einnahme" && typ !== "ausgabe") {
    res.status(400).json({ error: "typ muss einnahme oder ausgabe sein" });
    return;
  }

  try {
    const [created] = await db
      .insert(buchungenTable)
      .values({
        datum,
        beschreibung,
        betrag: (betrag as number).toFixed(2),
        typ,
        kategorieId: typeof kategorieId === "number" ? kategorieId : null,
        buchungskontoId: typeof buchungskontoId === "number" ? buchungskontoId : null,
        notiz: typeof notiz === "string" && notiz ? notiz : null,
        importBatch: typeof importBatch === "string" && importBatch ? importBatch : null,
      })
      .returning();

    res.status(201).json(created);
  } catch (err) {
    req.log.error({ err }, "Dropbox import DB error");
    res.status(500).json({ error: "Buchung konnte nicht gespeichert werden" });
  }
});

// GET /dropbox/status — test Dropbox connection
router.get("/status", async (req, res) => {
  try {
    const connectors = new ReplitConnectors();
    const response = await connectors.proxy("dropbox", "/2/users/get_current_account", {
      method: "POST",
      headers: { "Content-Type": "" },
    });
    if (!response.ok) {
      res.json({ ok: false, error: `HTTP ${response.status}` });
      return;
    }
    const data = await response.json() as {
      name?: { display_name?: string };
      email?: string;
    };
    res.json({
      ok: true,
      name: data.name?.display_name ?? null,
      email: data.email ?? null,
    });
  } catch (err) {
    req.log.error({ err }, "Dropbox status error");
    res.json({ ok: false, error: "Verbindungsfehler" });
  }
});

// List Dropbox folder
router.post("/list-folder", async (req, res) => {
  const path: unknown = req.body?.path;
  if (typeof path !== "string") {
    res.status(400).json({ error: "path is required" });
    return;
  }

  try {
    const connectors = new ReplitConnectors();
    const response = await connectors.proxy("dropbox", "/2/files/list_folder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path, recursive: false }),
    });

    if (!response.ok) {
      const errText = await response.text();
      res.status(502).json({ error: `Dropbox-Fehler: ${errText}` });
      return;
    }

    const data = await response.json() as { entries: Array<{ ".tag": string; name: string; path_display: string }> };
    const files = (data.entries ?? [])
      .filter((e) => e[".tag"] === "file" && e.name.toLowerCase().endsWith(".txt"))
      .map((e) => ({ name: e.name, path: e.path_display }));

    res.json({ files });
  } catch (err) {
    req.log.error({ err }, "Dropbox list-folder error");
    res.status(500).json({ error: "Interner Fehler beim Auflisten des Dropbox-Ordners" });
  }
});

export default router;
