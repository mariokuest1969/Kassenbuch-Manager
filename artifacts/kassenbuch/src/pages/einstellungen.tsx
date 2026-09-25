import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetDropboxConfig, getGetDropboxConfigQueryKey, useUpdateDropboxConfig, useGetDropboxStatus, getGetDropboxStatusQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { CreditCard, CloudDownload, CheckCircle2, XCircle, RefreshCw, Save, FolderOpen, Copy, ExternalLink, KeyRound, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL ?? "/";

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(`${BASE}api${path}`, opts);
  if (!res.ok) throw new Error(`Anfrage fehlgeschlagen (HTTP ${res.status})`);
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
  const queryClient = useQueryClient();
  const dropboxConfig = useGetDropboxConfig({ query: { queryKey: getGetDropboxConfigQueryKey(), retry: false, refetchOnWindowFocus: true } });
  const updateConfig = useUpdateDropboxConfig();
  const connection = useGetDropboxStatus({ query: { enabled: false, queryKey: getGetDropboxStatusQueryKey(), retry: false } });
  const [appKey, setAppKey] = useState("");
  const [appSecret, setAppSecret] = useState("");
  const [oauthReturn] = useState(() => new URLSearchParams(window.location.search).get("dropbox"));

  // ── Settings from DB ──
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loadingSettings, setLoadingSettings] = useState(true);

  // ── Dropbox ──
  const [dropboxFolder, setDropboxFolder] = useState("");
  const [dropboxStatus, setDropboxStatus] = useState<ConnectionStatus>(null);
  const [testingDropbox, setTestingDropbox] = useState(false);
  const [savingDropbox, setSavingDropbox] = useState(false);

  useEffect(() => {
    if (oauthReturn === "connected" || oauthReturn === "error") {
      void Promise.all([dropboxConfig.refetch(), connection.refetch()]);
    }
    // Only check once when arriving from the provider.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oauthReturn]);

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
      const result = await connection.refetch();
      if (result.error || !result.data) throw result.error ?? new Error("Keine Antwort");
      setDropboxStatus({ ...result.data, name: result.data.name ?? undefined, email: result.data.email ?? undefined });
    } catch {
      setDropboxStatus({ ok: false, error: "Netzwerkfehler" });
    } finally {
      setTestingDropbox(false);
    }
  };

  const handleSaveCredentials = async () => {
    const data = {
      ...(appKey.trim() ? { appKey: appKey.trim() } : {}),
      ...(appSecret.trim() ? { appSecret: appSecret.trim() } : {}),
    };
    if (!Object.keys(data).length) return;
    try {
      const config = await updateConfig.mutateAsync({ data });
      queryClient.setQueryData(getGetDropboxConfigQueryKey(), config);
      setAppKey("");
      setAppSecret("");
      setDropboxStatus(null);
      toast({ title: "Dropbox-Zugangsdaten gespeichert" });
    } catch {
      setAppSecret("");
      toast({ title: "Zugangsdaten konnten nicht gespeichert werden", variant: "destructive" });
    }
  };

  const copyRedirect = async () => {
    if (!dropboxConfig.data?.redirectUri) return;
    try {
      await navigator.clipboard.writeText(dropboxConfig.data.redirectUri);
      toast({ title: "Redirect-URI kopiert" });
    } catch {
      toast({ title: "Kopieren nicht möglich. Bitte URI manuell markieren.", variant: "destructive" });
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
    <div className="space-y-6 pb-8 max-w-2xl">
      <div>
        <p className="text-[11px] uppercase tracking-[0.2em] text-primary font-semibold mb-2">Kassenbuch / Verwaltung</p>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Einstellungen</h1>
        <p className="text-muted-foreground mt-1">Externe Verbindungen sicher einrichten und prüfen.</p>
      </div>

      {/* ── Dropbox ── */}
      <Card className="shadow-sm border-border overflow-hidden">
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center gap-3 p-5 sm:p-6 bg-primary/[0.045] border-b border-border">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <CloudDownload className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="font-semibold text-foreground">Dropbox</p>
              <p className="text-xs text-muted-foreground">Z-Abschlüsse aus roc.Kasse importieren</p>
            </div>
            <div className="ml-auto">
              <Button
                variant="outline" size="sm" className="min-h-10"
                onClick={handleTestDropbox}
                disabled={testingDropbox || dropboxConfig.isPending}
                data-testid="button-test-dropbox"
              >
                {testingDropbox
                  ? "Prüfe…"
                  : "Verbindung testen"}
              </Button>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
          {oauthReturn === "connected" && (
            <div role="status" data-testid="status-dropbox-oauth-success" className="flex gap-3 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm text-primary">
              <CheckCircle2 className="h-5 w-5 shrink-0" /><span>Dropbox-Anmeldung abgeschlossen. Der Verbindungsstatus wird aktualisiert.</span>
            </div>
          )}
          {oauthReturn === "error" && (
            <div role="alert" data-testid="status-dropbox-oauth-error" className="flex gap-3 rounded-lg border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive">
              <XCircle className="h-5 w-5 shrink-0" /><span>Dropbox konnte nicht verbunden werden. Prüfen Sie die Zugangsdaten und die Redirect-URI und versuchen Sie es erneut.</span>
            </div>
          )}

          {dropboxConfig.isPending ? (
            <div role="status" className="space-y-3 animate-pulse" aria-label="Dropbox-Konfiguration wird geladen">
              <div className="h-5 w-1/2 bg-muted rounded" /><div className="h-10 bg-muted rounded" /><div className="h-10 bg-muted rounded" />
            </div>
          ) : dropboxConfig.isError ? (
            <div role="alert" className="rounded-lg bg-destructive/10 border border-destructive/20 p-4 text-sm">
              <p>Die Dropbox-Konfiguration konnte nicht geladen werden.</p>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => dropboxConfig.refetch()} data-testid="button-retry-dropbox-config">Erneut versuchen</Button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2" data-testid="status-dropbox-configuration">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium", dropboxConfig.data?.appKeyConfigured && dropboxConfig.data?.appSecretConfigured ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                  <KeyRound className="h-3.5 w-3.5" /> Zugangsdaten {dropboxConfig.data?.appKeyConfigured && dropboxConfig.data?.appSecretConfigured ? "hinterlegt" : "unvollständig"}
                </span>
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium", dropboxConfig.data?.connected ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                  <ShieldCheck className="h-3.5 w-3.5" /> {dropboxConfig.data?.connected ? "Verbunden" : "Nicht verbunden"}
                </span>
              </div>
              {dropboxConfig.data?.connected && (dropboxConfig.data.name || dropboxConfig.data.email) && (
                <p data-testid="text-dropbox-account" className="text-sm text-muted-foreground">Verbundenes Konto: <span className="font-medium text-foreground">{dropboxConfig.data.name || dropboxConfig.data.email}</span>{dropboxConfig.data.name && dropboxConfig.data.email ? ` · ${dropboxConfig.data.email}` : ""}</p>
              )}

              <div className="border-t border-border pt-5 space-y-4">
                <div><h2 className="font-semibold text-foreground">1. App-Zugangsdaten</h2><p className="mt-1 text-xs text-muted-foreground leading-relaxed">App Key und App Secret Ihrer Dropbox-App eintragen. Bereits gespeicherte Werte werden aus Sicherheitsgründen nicht angezeigt. Leere Felder bleiben unverändert.</p></div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2"><label htmlFor="dropbox-app-key" className="text-sm font-medium">App Key</label><Input id="dropbox-app-key" data-testid="input-dropbox-app-key" autoComplete="off" value={appKey} onChange={(e) => setAppKey(e.target.value)} placeholder={dropboxConfig.data?.appKeyConfigured ? "Hinterlegt · ersetzen" : "App Key eingeben"} className="h-11" /></div>
                  <div className="space-y-2"><label htmlFor="dropbox-app-secret" className="text-sm font-medium">App Secret</label><Input id="dropbox-app-secret" data-testid="input-dropbox-app-secret" type="password" autoComplete="new-password" value={appSecret} onChange={(e) => setAppSecret(e.target.value)} placeholder={dropboxConfig.data?.appSecretConfigured ? "Hinterlegt · ersetzen" : "App Secret eingeben"} className="h-11" /></div>
                </div>
                <Button data-testid="button-save-dropbox-credentials" onClick={handleSaveCredentials} disabled={updateConfig.isPending || (!appKey.trim() && !appSecret.trim())} className="min-h-11">
                  <Save className="mr-2 h-4 w-4" />{updateConfig.isPending ? "Speichert…" : "Zugangsdaten speichern"}
                </Button>
              </div>

              <div className="border-t border-border pt-5 space-y-4">
                <div><h2 className="font-semibold text-foreground">2. Redirect-URI hinterlegen</h2><p className="mt-1 text-xs text-muted-foreground">Diese Adresse exakt in der Dropbox Developer Console unter „OAuth 2 Redirect URIs“ eintragen.</p></div>
                {dropboxConfig.data?.redirectUri ? (
                  <div className="flex items-stretch gap-2">
                    <code data-testid="text-dropbox-redirect-uri" className="flex-1 min-w-0 break-all select-all rounded-md border border-border bg-muted/40 px-3 py-3 text-xs text-foreground">{dropboxConfig.data.redirectUri}</code>
                    <Button variant="outline" data-testid="button-copy-dropbox-redirect-uri" aria-label="Redirect-URI kopieren" title="Redirect-URI kopieren" onClick={copyRedirect} className="min-h-11 shrink-0"><Copy className="h-4 w-4" /></Button>
                  </div>
                ) : <p className="text-sm text-muted-foreground">Noch keine Redirect-URI verfügbar.</p>}
              </div>

              <div className="border-t border-border pt-5 space-y-3">
                <div><h2 className="font-semibold text-foreground">3. Dropbox verbinden</h2><p className="mt-1 text-xs text-muted-foreground">Die offizielle Dropbox-Anmeldung öffnet sich in einem neuen Tab. Nach der Freigabe kehren Sie dort zu den Einstellungen zurück.</p></div>
                {dropboxConfig.data?.appKeyConfigured && dropboxConfig.data?.appSecretConfigured ? (
                  <Button asChild data-testid="button-connect-dropbox" className="min-h-11">
                    <a href={`${BASE}api/dropbox/oauth/start`} target="_blank" rel="noopener noreferrer">
                      {dropboxConfig.data?.connected ? "Konto erneut verbinden" : "Mit Dropbox verbinden"} <ExternalLink className="ml-2 h-4 w-4" />
                    </a>
                  </Button>
                ) : (
                  <Button disabled data-testid="button-connect-dropbox" className="min-h-11">
                    Mit Dropbox verbinden <ExternalLink className="ml-2 h-4 w-4" />
                  </Button>
                )}
                {(!dropboxConfig.data?.appKeyConfigured || !dropboxConfig.data?.appSecretConfigured) && <p className="text-xs text-muted-foreground">Bitte zuerst App Key und App Secret speichern.</p>}
              </div>
            </>
          )}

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
            <div className="flex flex-col sm:flex-row gap-2">
              <Input
                id="dropbox-folder"
                data-testid="input-dropbox-folder"
                aria-label="Standard-Ordner"
                value={dropboxFolder}
                onChange={(e) => setDropboxFolder(e.target.value)}
                placeholder="/roc.Kasse"
                className="h-9 font-mono text-sm"
                disabled={loadingSettings}
              />
              <Button
                size="sm" className="h-9 shrink-0"
                data-testid="button-save-dropbox-folder"
                onClick={handleSaveDropbox}
                disabled={savingDropbox || dropboxFolder === (settings.dropbox_ordner ?? "")}
              >
                {savingDropbox
                  ? <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  : <><Save className="mr-1.5 h-3.5 w-3.5" />Speichern</>}
              </Button>
            </div>
          </div>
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
