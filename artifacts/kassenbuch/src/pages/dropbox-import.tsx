import { useState, useRef, useMemo } from "react";
import {
  useListKategorien, getListKategorienQueryKey,
  useListBuchungskonten, getListBuchungskontenQueryKey,
} from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  CloudDownload, FolderOpen, FileText, AlertCircle, RefreshCw,
  Undo2, Trash2, CheckSquare, Square, Loader2, CheckCircle2, XCircle,
  ArrowUpAZ, ArrowDownAZ, ArrowUp01, ArrowDown01,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";

const BASE = import.meta.env.BASE_URL ?? "/";

function parseFilename(name: string): { datum: string; zNr: string } {
  const base = name.replace(/\.txt$/i, "");
  const parts = base.split("_");
  const zNr = parts[2] ?? "";
  const yymmdd = parts[3] ?? "";
  let datum = new Date().toISOString().split("T")[0];
  if (/^\d{6}$/.test(yymmdd)) {
    datum = `20${yymmdd.slice(0, 2)}-${yymmdd.slice(2, 4)}-${yymmdd.slice(4, 6)}`;
  }
  return { datum, zNr };
}

async function apiPost(path: string, body: unknown) {
  const res = await fetch(`${BASE}api/dropbox${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Unbekannter Fehler");
  return json;
}

interface DropboxFile { name: string; path: string; }
type FileStatus = "idle" | "loading" | "done" | "error";
interface FileState { file: DropboxFile; selected: boolean; status: FileStatus; error?: string; }

export default function DropboxImport() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [dropboxPath, setDropboxPath] = useState("");
  const [loadingFolder, setLoadingFolder] = useState(false);
  const [files, setFiles] = useState<FileState[] | null>(null);

  // Batch import settings
  const [typ, setTyp] = useState<"einnahme" | "ausgabe">("einnahme");
  const [kategorieId, setKategorieId] = useState<number | null>(null);
  const [buchungskontoId, setBuchungskontoId] = useState<number | null>(null);

  const [importing, setImporting] = useState(false);
  const [lastImportBatch, setLastImportBatch] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);
  const abortRef = useRef(false);

  type SortKey = "name" | "datum";
  type SortDir = "asc" | "desc";
  const [sortKey, setSortKey] = useState<SortKey>("datum");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const sortedFiles = useMemo(() => {
    if (!files) return null;
    return [...files].sort((a, b) => {
      let cmp = 0;
      if (sortKey === "name") {
        cmp = a.file.name.localeCompare(b.file.name, "de");
      } else {
        const { datum: da } = parseFilename(a.file.name);
        const { datum: db } = parseFilename(b.file.name);
        cmp = da.localeCompare(db);
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [files, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const { data: kategorien } = useListKategorien({ query: { queryKey: getListKategorienQueryKey() } });
  const { data: buchungskonten } = useListBuchungskonten({ query: { queryKey: getListBuchungskontenQueryKey() } });

  const relevantKategorien = kategorien?.filter(k => k.typ === typ || k.typ === "beide") ?? [];

  const selectedFiles = files?.filter(f => f.selected) ?? [];
  const allSelected = !!files?.length && files.every(f => f.selected);
  const someSelected = selectedFiles.length > 0;
  const doneCount = files?.filter(f => f.status === "done").length ?? 0;
  const errorCount = files?.filter(f => f.status === "error").length ?? 0;

  const handleListFolder = async () => {
    const path = dropboxPath.trim();
    setLoadingFolder(true);
    setFiles(null);
    setLastImportBatch(null);
    try {
      const data = await apiPost("/list-folder", { path });
      setFiles((data.files as DropboxFile[]).map(f => ({ file: f, selected: false, status: "idle" })));
      if (!data.files.length) {
        toast({ title: "Keine TXT-Dateien gefunden", description: "Im angegebenen Ordner liegen keine .txt-Dateien." });
      }
    } catch (err: any) {
      toast({ title: "Fehler", description: err.message, variant: "destructive" });
    } finally {
      setLoadingFolder(false);
    }
  };

  const toggleFile = (path: string) => {
    setFiles(prev => prev?.map(f => f.file.path === path ? { ...f, selected: !f.selected } : f) ?? null);
  };

  const toggleAll = () => {
    setFiles(prev => prev?.map(f => ({ ...f, selected: !allSelected })) ?? null);
  };

  const setFileStatus = (path: string, status: FileStatus, error?: string) => {
    setFiles(prev => prev?.map(f => f.file.path === path ? { ...f, status, error } : f) ?? null);
  };

  const handleImport = async () => {
    if (!someSelected) return;
    setImporting(true);
    abortRef.current = false;
    const batch = crypto.randomUUID();

    let successCount = 0;
    let failCount = 0;

    for (const fs of selectedFiles) {
      if (abortRef.current) break;
      setFileStatus(fs.file.path, "loading");
      try {
        const { datum, zNr } = parseFilename(fs.file.name);
        const preview = await apiPost("/preview", { path: fs.file.path });
        const brutto: number = preview.preview.brutto;
        const anzahlBelege: number = preview.preview.anzahlBelege;
        const anzahlGaeste: number = preview.preview.anzahlGaeste;
        const zLabel = zNr ? ` Z${zNr}` : "";
        const beschreibung = `Tagesabschluss${zLabel}`.trim();
        const notiz = `Z${zNr} | Belege: ${anzahlBelege} | Gäste: ${anzahlGaeste}`;

        await apiPost("/import", {
          datum,
          beschreibung,
          betrag: brutto,
          typ,
          kategorieId: kategorieId ?? null,
          buchungskontoId: buchungskontoId ?? null,
          notiz,
          importBatch: batch,
        });
        setFileStatus(fs.file.path, "done");
        successCount++;
      } catch (err: any) {
        setFileStatus(fs.file.path, "error", err.message);
        failCount++;
      }
    }

    setLastImportBatch(batch);
    setImporting(false);

    if (successCount > 0) {
      queryClient.invalidateQueries();
      toast({
        title: `${successCount} Datei${successCount !== 1 ? "en" : ""} importiert`,
        description: failCount > 0 ? `${failCount} fehlgeschlagen.` : undefined,
      });
    } else if (failCount > 0) {
      toast({ title: "Import fehlgeschlagen", description: `${failCount} Fehler.`, variant: "destructive" });
    }
  };

  const handleUndo = async () => {
    if (!lastImportBatch) return;
    setUndoing(true);
    try {
      const res = await fetch(`${BASE}api/buchungen/batch/${lastImportBatch}`, { method: "DELETE" });
      const json = await res.json();
      setLastImportBatch(null);
      // Reset done/error statuses back to idle for re-import
      setFiles(prev => prev?.map(f => ({ ...f, status: "idle" })) ?? null);
      toast({ title: "Import rückgängig gemacht", description: `${json.deleted} Buchung(en) gelöscht.` });
    } catch (err: any) {
      toast({ title: "Fehler beim Rückgängig machen", description: err.message, variant: "destructive" });
    } finally {
      setUndoing(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Dropbox Import</h1>
        <p className="text-muted-foreground mt-1">Tagesabschlüsse aus roc.Kasse direkt aus Dropbox importieren.</p>
      </div>

      {/* Step 1: Folder */}
      <Card className="shadow-sm border-border border-l-4 border-l-primary">
        <CardContent className="p-4">
          <p className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-primary" />
            Schritt 1: Dropbox-Ordner auswählen
          </p>
          <div className="flex gap-2">
            <Input
              placeholder="/Kassensystem/Abschlüsse (leer = Root)"
              className="h-9"
              value={dropboxPath}
              onChange={(e) => setDropboxPath(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleListFolder(); }}
            />
            <Button type="button" size="sm" className="h-9 shrink-0" onClick={handleListFolder} disabled={loadingFolder || importing}>
              {loadingFolder
                ? <RefreshCw className="h-4 w-4 animate-spin" />
                : <><FolderOpen className="mr-2 h-4 w-4" />Öffnen</>}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Tragen Sie den Dropbox-Pfad zum Ordner ein (z.B. <code className="bg-muted px-1 rounded">/Kassensystem/Abschlüsse</code>). Leer lassen für den Haupt-Ordner.
          </p>
        </CardContent>
      </Card>

      {/* Step 2: File list with multi-select */}
      {files !== null && (
        <Card className="shadow-sm border-border">
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                <FileText className="h-4 w-4 text-primary" />
                Schritt 2: Dateien auswählen
              </p>
              <div className="flex items-center gap-2">
                {files.length > 0 && (
                  <div className="flex items-center gap-1 border border-border rounded-md overflow-hidden text-xs">
                    <button
                      type="button"
                      onClick={() => toggleSort("name")}
                      disabled={importing}
                      className={cn(
                        "flex items-center gap-1 px-2 py-1.5 transition-colors",
                        sortKey === "name"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted"
                      )}
                    >
                      {sortKey === "name" && sortDir === "desc"
                        ? <ArrowDownAZ className="h-3.5 w-3.5" />
                        : <ArrowUpAZ className="h-3.5 w-3.5" />}
                      Name
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleSort("datum")}
                      disabled={importing}
                      className={cn(
                        "flex items-center gap-1 px-2 py-1.5 border-l border-border transition-colors",
                        sortKey === "datum"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted"
                      )}
                    >
                      {sortKey === "datum" && sortDir === "desc"
                        ? <ArrowDown01 className="h-3.5 w-3.5" />
                        : <ArrowUp01 className="h-3.5 w-3.5" />}
                      Datum
                    </button>
                  </div>
                )}
                {files.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAll}
                    disabled={importing}
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {allSelected
                      ? <CheckSquare className="h-4 w-4 text-primary" />
                      : <Square className="h-4 w-4" />}
                    {allSelected ? "Alle abwählen" : "Alle auswählen"}
                  </button>
                )}
              </div>
            </div>

            {files.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                <AlertCircle className="h-4 w-4" />
                Keine TXT-Dateien in diesem Ordner gefunden.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-md border border-border overflow-hidden">
                {(sortedFiles ?? files).map((fs) => (
                  <div
                    key={fs.file.path}
                    className={cn(
                      "flex items-center gap-3 px-4 py-2.5 transition-colors",
                      fs.selected && fs.status === "idle" && "bg-primary/5",
                      fs.status === "done" && "bg-green-50",
                      fs.status === "error" && "bg-red-50",
                      fs.status === "loading" && "bg-muted/40",
                    )}
                  >
                    <Checkbox
                      checked={fs.selected}
                      onCheckedChange={() => toggleFile(fs.file.path)}
                      disabled={importing || fs.status === "done"}
                      className="shrink-0"
                    />
                    <FileText className={cn(
                      "h-4 w-4 shrink-0",
                      fs.status === "done" ? "text-green-600" :
                      fs.status === "error" ? "text-red-500" :
                      fs.selected ? "text-primary" : "text-muted-foreground"
                    )} />
                    <span className={cn(
                      "flex-1 text-sm truncate",
                      fs.status === "done" && "text-green-800",
                      fs.status === "error" && "text-red-700",
                    )}>
                      {fs.file.name}
                    </span>
                    {/* Status indicator */}
                    {fs.status === "loading" && <Loader2 className="h-4 w-4 text-primary animate-spin shrink-0" />}
                    {fs.status === "done" && <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />}
                    {fs.status === "error" && (
                      <span className="flex items-center gap-1 text-xs text-red-600 shrink-0">
                        <XCircle className="h-4 w-4" />
                        {fs.error ?? "Fehler"}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* Selection summary */}
            {someSelected && (
              <p className="text-xs text-muted-foreground">
                {selectedFiles.length} von {files.length} Datei{files.length !== 1 ? "en" : ""} ausgewählt
                {doneCount > 0 && <span className="text-green-700 ml-2">· {doneCount} importiert</span>}
                {errorCount > 0 && <span className="text-red-600 ml-2">· {errorCount} Fehler</span>}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 3: Batch settings + import */}
      {someSelected && (
        <Card className="shadow-sm border-border border-l-4 border-l-primary">
          <CardContent className="p-4 space-y-4">
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <CloudDownload className="h-4 w-4 text-primary" />
              Schritt 3: Einstellungen &amp; Import
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Typ */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Typ</label>
                <Select value={typ} onValueChange={(v) => { setTyp(v as "einnahme" | "ausgabe"); setKategorieId(null); }}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="einnahme">Einnahme</SelectItem>
                    <SelectItem value="ausgabe">Ausgabe</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Kategorie */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Kategorie</label>
                <Select
                  value={kategorieId?.toString() ?? "none"}
                  onValueChange={(v) => setKategorieId(v === "none" ? null : parseInt(v))}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="Keine" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Keine Kategorie</SelectItem>
                    {relevantKategorien.map(k => (
                      <SelectItem key={k.id} value={k.id.toString()}>
                        <div className="flex items-center gap-2">
                          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: k.farbe }} />
                          {k.name}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Buchungskonto */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-foreground">Buchungskonto</label>
                <Select
                  value={buchungskontoId?.toString() ?? "none"}
                  onValueChange={(v) => setBuchungskontoId(v === "none" ? null : parseInt(v))}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="Keines" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Kein Konto</SelectItem>
                    {buchungskonten?.map(k => (
                      <SelectItem key={k.id} value={k.id.toString()}>
                        <span className="font-mono mr-2">{k.nummer}</span>{k.bezeichnung}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              Datum und Beschreibung werden automatisch aus dem Dateinamen ermittelt. Die Einstellungen oben gelten für alle ausgewählten Dateien.
            </p>

            <div className="flex items-center gap-3 flex-wrap">
              <Button
                onClick={handleImport}
                disabled={importing || !someSelected}
                className="h-9"
              >
                {importing
                  ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Importiere…</>
                  : <><CloudDownload className="mr-2 h-4 w-4" />{selectedFiles.filter(f => f.status !== "done").length} Datei{selectedFiles.filter(f => f.status !== "done").length !== 1 ? "en" : ""} importieren</>}
              </Button>

              {lastImportBatch && !importing && (
                <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-1.5">
                  <Trash2 className="h-3.5 w-3.5 text-destructive shrink-0" />
                  <span className="text-xs text-destructive">Letzten Import rückgängig machen?</span>
                  <Button
                    type="button" variant="destructive" size="sm" className="h-7 text-xs"
                    disabled={undoing}
                    onClick={handleUndo}
                  >
                    {undoing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <><Undo2 className="h-3.5 w-3.5 mr-1" />Rückgängig</>}
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
