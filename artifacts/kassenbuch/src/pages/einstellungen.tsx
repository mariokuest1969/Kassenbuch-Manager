import { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Settings, CreditCard, CloudDownload, CheckCircle2, XCircle, RefreshCw, Save, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL ?? "/";

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${BASE}api${path}`, opts);
  return res.json();
}

type ConnectionStatus = {
  ok: boolean;
  error?: string;
  name?: string;
  email?: string;
  merchantCode?: string;
} | null;

export default function Einstellungen() {
  const { toast } = useToast();

  // ── Settings from DB ──
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loadingSettings, setLoadingSettings] = useState(true);

  // ── Dropbox ──
  const [dropboxFolder, setDropboxFolder] = useState("");
  const [dropboxStatus, setDropboxStatus] = useState<ConnectionStatus>(null);
  const [testingDropbox, setTestingDropbox] = useState(false);
  const [savingDropbox, setSavingDropbox] = useState(false);

  // ── SumUp ──
  const [sumupStatus, setSumupStatus] = useState<ConnectionStatus>(null);
  const [testingSumup, setTestingSumup] = useState(false);

  // Load settings on mount
  useEffect(() => {
    apiFetch("/einstellungen")
      .then((data) => {
        setSettings(data);
        setDropboxFolder(data.dropbox_ordner ?? "");
      })
      .catch(() => toast({ title: "Einstellungen konnten nicht geladen werden", variant: "destructive" }))
      .finally(() => setLoadingSettings(false));
  }, []);

  // ── Dropbox ──
  const handleTestDropbox = async () => {
    setTestingDropbox(true);
    setDropboxStatus(null);
    try {
      const data = await apiFetch("/dropbox/status");
      setDropboxStatus(data);
    } catch {
      setDropboxStatus({ ok: false, error: "Netzwerkfehler" });
    } finally {
      setTestingDropbox(false);
    }
  };

  const handleSaveDropbox = async () => {
    setSavingDropbox(true);
    try {
      await apiFetch("/einstellungen", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dropbox_ordner: dropboxFolder }),
      });
      toast({ title: "Dropbox-Ordner gespeichert" });
      setSettings((prev) => ({ ...prev, dropbox_ordner: dropboxFolder }));
    } catch {
      toast({ title: "Fehler beim Speichern", variant: "destructive" });
    } finally {
      setSavingDropbox(false);
    }
  };

  // ── SumUp ──
  const handleTestSumup = async () => {
    setTestingSumup(true);
    setSumupStatus(null);
    try {
      const data = await apiFetch("/sumup/status");
      setSumupStatus(data);
    } catch {
      setSumupStatus({ ok: false, error: "Netzwerkfehler" });
    } finally {
      setTestingSumup(false);
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-0 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Einstellungen</h1>
        <p className="text-muted-foreground mt-1">Verbindungen konfigurieren und testen.</p>
      </div>

      {/* ── Dropbox ── */}
      <Card className="shadow-sm border-border border-l-4 border-l-[#0061ff]">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0061ff]/10">
              <CloudDownload className="h-5 w-5 text-[#0061ff]" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Dropbox</p>
              <p className="text-xs text-muted-foreground">roc.Kasse Z-Abschluss Dateien</p>
            </div>
            <div className="ml-auto">
              <Button
                variant="outline" size="sm" className="h-8"
                onClick={handleTestDropbox}
                disabled={testingDropbox}
              >
                {testingDropbox
                  ? <><RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />Testen…</>
                  : "Verbindung testen"}
              </Button>
            </div>
          </div>

          {/* Connection status */}
          {dropboxStatus && (
            <div className={cn(
              "flex items-start gap-2 rounded-md px-3 py-2.5 text-sm",
              dropboxStatus.ok
                ? "bg-green-50 text-green-800 border border-green-200"
                : "bg-red-50 text-red-800 border border-red-200"
            )}>
              {dropboxStatus.ok
                ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                : <XCircle className="h-4 w-4 shrink-0 mt-0.5" />}
              <div>
                {dropboxStatus.ok
                  ? <>
                      <span className="font-medium">Verbunden</span>
                      {dropboxStatus.name && <span className="ml-2 text-green-700">· {dropboxStatus.name}</span>}
                      {dropboxStatus.email && <span className="ml-2 text-green-600 text-xs">({dropboxStatus.email})</span>}
                    </>
                  : <><span className="font-medium">Fehler:</span> {dropboxStatus.error}</>}
              </div>
            </div>
          )}

          {/* Folder setting */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-foreground flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4 text-muted-foreground" />
              Standard-Ordner
            </label>
            <p className="text-xs text-muted-foreground">
              Dropbox-Pfad zum roc.Kasse Export-Ordner (z.B. <code className="font-mono bg-muted px-1 rounded">/roc.Kasse</code>).
              Wird im Dropbox-Import als Vorauswahl verwendet.
            </p>
            <div className="flex gap-2">
              <Input
                value={dropboxFolder}
                onChange={(e) => setDropboxFolder(e.target.value)}
                placeholder="/roc.Kasse"
                className="h-9 font-mono text-sm"
                disabled={loadingSettings}
              />
              <Button
                size="sm" className="h-9 shrink-0"
                onClick={handleSaveDropbox}
                disabled={savingDropbox || dropboxFolder === (settings.dropbox_ordner ?? "")}
              >
                {savingDropbox
                  ? <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  : <><Save className="mr-1.5 h-3.5 w-3.5" />Speichern</>}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Die Dropbox-Anmeldung wird über die Replit-Integration verwaltet. Um das verknüpfte Konto zu wechseln, wende dich an den Administrator.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* ── SumUp ── */}
      <Card className="shadow-sm border-border border-l-4 border-l-[#00b4d8]">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#00b4d8]/10">
              <CreditCard className="h-5 w-5 text-[#00b4d8]" />
            </div>
            <div>
              <p className="font-semibold text-foreground">SumUp</p>
              <p className="text-xs text-muted-foreground">Kartenzahlungen / Tagesumsätze</p>
            </div>
            <div className="ml-auto">
              <Button
                variant="outline" size="sm" className="h-8"
                onClick={handleTestSumup}
                disabled={testingSumup}
              >
                {testingSumup
                  ? <><RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />Testen…</>
                  : "Verbindung testen"}
              </Button>
            </div>
          </div>

          {/* Connection status */}
          {sumupStatus && (
            <div className={cn(
              "flex items-start gap-2 rounded-md px-3 py-2.5 text-sm",
              sumupStatus.ok
                ? "bg-green-50 text-green-800 border border-green-200"
                : "bg-red-50 text-red-800 border border-red-200"
            )}>
              {sumupStatus.ok
                ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                : <XCircle className="h-4 w-4 shrink-0 mt-0.5" />}
              <div>
                {sumupStatus.ok
                  ? <>
                      <span className="font-medium">Verbunden</span>
                      {sumupStatus.name && <span className="ml-2 text-green-700">· {sumupStatus.name}</span>}
                      {sumupStatus.email && <span className="ml-2 text-green-600 text-xs">({sumupStatus.email})</span>}
                      {sumupStatus.merchantCode && (
                        <span className="ml-2 text-green-600 text-xs font-mono">#{sumupStatus.merchantCode}</span>
                      )}
                    </>
                  : <><span className="font-medium">Fehler:</span> {sumupStatus.error}</>}
              </div>
            </div>
          )}

          <div className="rounded-md bg-muted/40 px-3 py-2.5 text-xs text-muted-foreground space-y-1">
            <p className="font-medium text-foreground text-sm">API-Schlüssel aktualisieren</p>
            <p>
              Der SumUp API-Schlüssel (Secret Key, beginnt mit <code className="font-mono bg-muted px-1 rounded">sup_sk_</code>) ist als
              Replit Secret hinterlegt.
            </p>
            <ol className="list-decimal list-inside space-y-0.5 mt-1">
              <li>SumUp Dashboard öffnen → API-Schlüssel generieren</li>
              <li>In Replit: Werkzeuge → Secrets → <code className="font-mono bg-muted px-1 rounded">SUMUP_API_KEY</code> aktualisieren</li>
              <li>API-Server neu starten (Workflow „API Server" stoppen &amp; starten)</li>
              <li>Hier „Verbindung testen" klicken zur Bestätigung</li>
            </ol>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
