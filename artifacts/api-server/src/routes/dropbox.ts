import { Router } from "express";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "@workspace/db";
import { buchungenTable } from "@workspace/db";
import {
  connectDropbox, dropboxRequest, getDropboxApp, getDropboxSettings,
  publicDropboxConfig, saveDropboxCredentials, getDropboxRedirectUri,
} from "../lib/dropboxClient";
import { signValue, verifySignedValue } from "../lib/appSecurity";

const router = Router();
const stateCookie = "dropbox_oauth_state";
const stateDuration = 10 * 60 * 1000;

router.get("/config", async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(publicDropboxConfig(req, await getDropboxSettings()));
});

router.patch("/config", async (req, res) => {
  const body = req.body as { appKey?: unknown; appSecret?: unknown } | undefined;
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some((key) => key !== "appKey" && key !== "appSecret") ||
      (body.appKey !== undefined && (typeof body.appKey !== "string" || body.appKey.trim().length === 0 || body.appKey.length > 256)) ||
      (body.appSecret !== undefined && (typeof body.appSecret !== "string" || body.appSecret.trim().length === 0 || body.appSecret.length > 256))) {
    res.status(400).json({ error: "Bitte einen gültigen App Key und ein App Secret eingeben." });
    return;
  }
  await saveDropboxCredentials(
    typeof body.appKey === "string" ? body.appKey.trim() : undefined,
    typeof body.appSecret === "string" ? body.appSecret.trim() : undefined,
  );
  res.set("Cache-Control", "no-store");
  res.json(publicDropboxConfig(req, await getDropboxSettings()));
});

router.get("/oauth/start", async (req, res) => {
  const saved = await getDropboxSettings();
  const app = getDropboxApp(saved);
  if (!app) {
    res.status(400).json({ error: "Bitte zuerst Dropbox App Key und App Secret speichern." });
    return;
  }
  const state = signValue(`${Date.now()}-${randomBytes(24).toString("base64url")}`, "dropbox-oauth");
  res.cookie(stateCookie, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || req.secure,
    path: "/api/dropbox/oauth",
    maxAge: stateDuration,
  });
  const authorize = new URL("https://www.dropbox.com/oauth2/authorize");
  authorize.searchParams.set("client_id", app.appKey);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("token_access_type", "offline");
  authorize.searchParams.set("redirect_uri", getDropboxRedirectUri(req));
  authorize.searchParams.set("scope", "account_info.read files.metadata.read files.content.read");
  authorize.searchParams.set("state", state);
  res.redirect(302, authorize.toString());
});

// Dropbox redirects back from another origin: this endpoint is public, but
// the short-lived, signed state must match the browser's HTTP-only cookie.
router.get("/oauth/callback", async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const cookie = req.cookies?.[stateCookie];
  const payload = verifySignedValue(state, "dropbox-oauth");
  const issuedAt = payload ? Number(payload.split("-")[0]) : NaN;
  if (typeof cookie !== "string" || cookie.length !== state.length ||
      !timingSafeEqual(Buffer.from(cookie), Buffer.from(state)) ||
      !Number.isFinite(issuedAt) || issuedAt > Date.now() ||
      Date.now() - issuedAt > stateDuration) {
    res.status(400).send("Ungültige oder abgelaufene Dropbox-Freigabe. Bitte in der App erneut starten.");
    return;
  }
  res.clearCookie(stateCookie, {
    httpOnly: true, sameSite: "lax",
    secure: process.env.NODE_ENV === "production" || req.secure,
    path: "/api/dropbox/oauth",
  });
  if (req.query.error || typeof req.query.code !== "string" || !req.query.code) {
    res.redirect("/einstellungen?dropbox=error");
    return;
  }
  try {
    await connectDropbox(req, req.query.code);
    res.redirect("/einstellungen?dropbox=connected");
  } catch (err) {
    req.log.warn({ err }, "Dropbox OAuth konnte nicht abgeschlossen werden");
    res.redirect("/einstellungen?dropbox=error");
  }
});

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
    const linkData = await dropboxRequest<{ link: string }>("/2/files/get_temporary_link", { path });
    if (!linkData.link) {
      res.status(502).json({ error: "Kein Download-Link erhalten" });
      return;
    }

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
    const data = await dropboxRequest<{
      name?: { display_name?: string };
      email?: string;
    }>("/2/users/get_current_account");
    res.json({
      ok: true,
      name: data.name?.display_name ?? null,
      email: data.email ?? null,
    });
  } catch (err) {
    req.log.warn({ err }, "Dropbox status error");
    res.json({ ok: false, error: err instanceof Error ? err.message : "Verbindungsfehler" });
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
    type FolderPage = {
      entries: Array<{ ".tag": string; name: string; path_display: string }>;
      has_more: boolean;
      cursor: string;
    };
    let data = await dropboxRequest<FolderPage>("/2/files/list_folder", { path, recursive: false });
    const entries = [...(data.entries ?? [])];
    while (data.has_more) {
      data = await dropboxRequest<FolderPage>("/2/files/list_folder/continue", { cursor: data.cursor });
      entries.push(...(data.entries ?? []));
    }
    const files = entries
      .filter((e) => e[".tag"] === "file" && e.name.toLowerCase().endsWith(".txt"))
      .map((e) => ({ name: e.name, path: e.path_display }));

    res.json({ files });
  } catch (err) {
    req.log.warn({ err }, "Dropbox list-folder error");
    res.status(502).json({ error: err instanceof Error ? err.message : "Dropbox-Ordner konnte nicht geladen werden." });
  }
});

export default router;
