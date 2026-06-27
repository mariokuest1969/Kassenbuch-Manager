import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useListKategorien, getListKategorienQueryKey, useListBuchungskonten, getListBuchungskontenQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { CloudDownload, FolderOpen, FileText, Check, AlertCircle, RefreshCw, Undo2, Trash2 } from "lucide-react";
import { cn, formatCurrency } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL ?? "/";

// Parse rocInvoiceItem_LakeHouse_0035_260604_224729
// Segments: [0]=rocInvoiceItem [1]=Location [2]=ZNr [3]=YYMMDD [4]=Time
function parseFilename(name: string): { datum: string; zNr: string } {
  const base = name.replace(/\.txt$/i, "");
  const parts = base.split("_");
  // Z-Nummer is the 3rd segment (index 2), YYMMDD is 4th (index 3)
  const zNr = parts[2] ?? "";
  const yymmdd = parts[3] ?? "";
  let datum = new Date().toISOString().split("T")[0];
  if (/^\d{6}$/.test(yymmdd)) {
    const yy = yymmdd.slice(0, 2);
    const mm = yymmdd.slice(2, 4);
    const dd = yymmdd.slice(4, 6);
    datum = `20${yy}-${mm}-${dd}`;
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

interface PreviewData {
  titel: string;
  brutto: number;
  barbestand: number;
  anzahlBelege: number;
  anzahlGaeste: number;
}

interface DropboxFile {
  name: string;
  path: string;
}

const importSchema = z.object({
  datum: z.string().min(1, "Datum erforderlich"),
  beschreibung: z.string().min(1, "Beschreibung erforderlich"),
  betrag: z.coerce.number().positive("Betrag muss größer als 0 sein"),
  typ: z.enum(["einnahme", "ausgabe"]),
  kategorieId: z.number().nullable().optional(),
  buchungskontoId: z.number().nullable().optional(),
  notiz: z.string().optional(),
});
type ImportFormValues = z.infer<typeof importSchema>;

export default function DropboxImport() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [dropboxPath, setDropboxPath] = useState("");
  const [folderFiles, setFolderFiles] = useState<DropboxFile[] | null>(null);
  const [loadingFolder, setLoadingFolder] = useState(false);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [imported, setImported] = useState(false);
  const [lastImportBatch, setLastImportBatch] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  const { data: kategorien } = useListKategorien({ query: { queryKey: getListKategorienQueryKey() } });
  const { data: buchungskonten } = useListBuchungskonten({ query: { queryKey: getListBuchungskontenQueryKey() } });

  const form = useForm<ImportFormValues>({
    resolver: zodResolver(importSchema),
    defaultValues: {
      datum: new Date().toISOString().split("T")[0],
      beschreibung: "",
      betrag: 0,
      typ: "einnahme",
      kategorieId: null,
      buchungskontoId: null,
      notiz: "",
    },
  });

  const typWatch = form.watch("typ");
  const relevantKategorien = kategorien?.filter(k => k.typ === typWatch || k.typ === "beide") || [];

  const handleListFolder = async () => {
    const path = dropboxPath.trim() || "";
    setLoadingFolder(true);
    setFolderFiles(null);
    setPreview(null);
    setSelectedFile(null);
    setImported(false);
    try {
      const data = await apiPost("/list-folder", { path });
      setFolderFiles(data.files);
      if (data.files.length === 0) {
        toast({ title: "Keine TXT-Dateien gefunden", description: "Im angegebenen Ordner liegen keine .txt-Dateien." });
      }
    } catch (err: any) {
      toast({ title: "Fehler", description: err.message, variant: "destructive" });
    } finally {
      setLoadingFolder(false);
    }
  };

  const handleSelectFile = async (filePath: string, fileName: string) => {
    setSelectedFile(filePath);
    setLoadingPreview(true);
    setPreview(null);
    setImported(false);
    try {
      const { datum, zNr } = parseFilename(fileName);
      const data = await apiPost("/preview", { path: filePath });
      setPreview(data.preview);
      const zLabel = zNr ? ` Z${zNr}` : "";
      form.reset({
        datum,
        beschreibung: `Tagesabschluss${zLabel}`.trim(),
        betrag: data.preview.brutto,
        typ: "einnahme",
        kategorieId: null,
        buchungskontoId: null,
        notiz: `Z${zNr} | Belege: ${data.preview.anzahlBelege} | Gäste: ${data.preview.anzahlGaeste}`,
      });
    } catch (err: any) {
      toast({ title: "Fehler beim Lesen der Datei", description: err.message, variant: "destructive" });
    } finally {
      setLoadingPreview(false);
    }
  };

  const onSubmit = async (data: ImportFormValues) => {
    if (!selectedFile) return;
    setImporting(true);
    const batch = crypto.randomUUID();
    try {
      await apiPost("/import", { ...data, path: selectedFile, importBatch: batch });
      setImported(true);
      setLastImportBatch(batch);
      toast({ title: "Import erfolgreich", description: `„${data.beschreibung}" wurde als Buchung gespeichert.` });
    } catch (err: any) {
      toast({ title: "Import fehlgeschlagen", description: err.message, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  const handleUndo = async () => {
    if (!lastImportBatch) return;
    setUndoing(true);
    try {
      const res = await fetch(`${BASE}api/buchungen/batch/${lastImportBatch}`, { method: "DELETE" });
      const json = await res.json();
      setLastImportBatch(null);
      setImported(false);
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
        <p className="text-muted-foreground mt-1">
          Tagesabschlüsse aus roc.Kasse direkt aus Dropbox importieren.
        </p>
      </div>

      {/* Step 1: Folder path */}
      <Card className="shadow-sm border-border border-l-4 border-l-primary">
        <CardContent className="p-4">
          <p className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-primary" />
            Schritt 1: Dropbox-Ordner auswählen
          </p>
          <div className="flex gap-2">
            <Input
              placeholder="/Kassensystem (leer = Root)"
              className="h-9"
              value={dropboxPath}
              onChange={(e) => setDropboxPath(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") handleListFolder(); }}
            />
            <Button type="button" size="sm" className="h-9 shrink-0" onClick={handleListFolder} disabled={loadingFolder}>
              {loadingFolder ? <RefreshCw className="h-4 w-4 animate-spin" /> : <><FolderOpen className="mr-2 h-4 w-4" />Öffnen</>}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Tragen Sie den Dropbox-Pfad zum Ordner ein (z.B. <code className="bg-muted px-1 rounded">/Kassensystem/Abschlüsse</code>). Leer lassen für den Haupt-Ordner.
          </p>
        </CardContent>
      </Card>

      {/* Step 2: File list */}
      {folderFiles !== null && (
        <Card className="shadow-sm border-border">
          <CardContent className="p-4">
            <p className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Schritt 2: Datei auswählen
            </p>
            {folderFiles.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                <AlertCircle className="h-4 w-4" />
                Keine TXT-Dateien in diesem Ordner gefunden.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-md border border-border overflow-hidden">
                {folderFiles.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => handleSelectFile(f.path, f.name)}
                    className={cn(
                      "w-full flex items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-muted/50",
                      selectedFile === f.path && "bg-primary/5 font-medium"
                    )}
                  >
                    <FileText className={cn("h-4 w-4 shrink-0", selectedFile === f.path ? "text-primary" : "text-muted-foreground")} />
                    <span className="flex-1">{f.name}</span>
                    {selectedFile === f.path && <Check className="h-4 w-4 text-primary shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 3: Preview + form */}
      {loadingPreview && (
        <Card className="shadow-sm border-border">
          <CardContent className="p-4 space-y-3">
            <Skeleton className="h-4 w-48" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-16" />)}
            </div>
          </CardContent>
        </Card>
      )}

      {preview && !loadingPreview && (
        <>
          {/* Preview summary cards */}
          <Card className="shadow-sm border-border">
            <CardContent className="p-4">
              <p className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <CloudDownload className="h-4 w-4 text-primary" />
                Vorschau: {preview.titel || "roc.Kasse Abschluss"}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground">Brutto-Umsatz</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">{formatCurrency(preview.brutto)}</p>
                </div>
                <div className="rounded-lg border border-border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground">Barbestand</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">{formatCurrency(preview.barbestand)}</p>
                </div>
                <div className="rounded-lg border border-border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground">Belege</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">{preview.anzahlBelege}</p>
                </div>
                <div className="rounded-lg border border-border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground">Gäste</p>
                  <p className="text-lg font-bold text-foreground mt-0.5">{preview.anzahlGaeste}</p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Step 3: import form */}
          <Card className="shadow-sm border-border border-l-4 border-l-primary">
            <CardContent className="p-4">
              <p className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <Check className="h-4 w-4 text-primary" />
                Schritt 3: Als Buchung speichern
              </p>
              {imported ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 text-sm text-primary font-medium">
                    <Check className="h-5 w-5 shrink-0" />
                    Erfolgreich importiert! Sie können eine weitere Datei aus der Liste auswählen.
                  </div>
                  {lastImportBatch && (
                    <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2">
                      <Trash2 className="h-4 w-4 text-destructive shrink-0" />
                      <span className="text-sm text-destructive flex-1">Fehler beim Import? Letzten Import rückgängig machen.</span>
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
              ) : (
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)}>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                      <FormField control={form.control} name="typ" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Typ</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl><SelectTrigger className="h-9"><SelectValue /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="einnahme">Einnahme</SelectItem>
                              <SelectItem value="ausgabe">Ausgabe</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="datum" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Datum</FormLabel>
                          <FormControl><Input type="date" className="h-9" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="betrag" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Betrag (€)</FormLabel>
                          <FormControl><Input type="number" step="0.01" min="0.01" className="h-9" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="beschreibung" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Beschreibung</FormLabel>
                          <FormControl><Input className="h-9" {...field} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                      <FormField control={form.control} name="kategorieId" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Kategorie</FormLabel>
                          <Select onValueChange={(v) => field.onChange(v === "none" ? null : parseInt(v))} value={field.value?.toString() || "none"}>
                            <FormControl><SelectTrigger className="h-9"><SelectValue placeholder="Keine" /></SelectTrigger></FormControl>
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
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="buchungskontoId" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Buchungskonto</FormLabel>
                          <Select onValueChange={(v) => field.onChange(v === "none" ? null : parseInt(v))} value={field.value?.toString() ?? "none"}>
                            <FormControl><SelectTrigger className="h-9"><SelectValue placeholder="Keines" /></SelectTrigger></FormControl>
                            <SelectContent>
                              <SelectItem value="none">Kein Konto</SelectItem>
                              {buchungskonten?.map(k => (
                                <SelectItem key={k.id} value={k.id.toString()}>
                                  <span className="font-mono mr-2">{k.nummer}</span>{k.bezeichnung}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <FormField control={form.control} name="notiz" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs">Notiz</FormLabel>
                          <FormControl><Input className="h-9" {...field} value={field.value || ""} /></FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />
                      <Button type="submit" size="sm" disabled={importing} className="h-9">
                        {importing ? <><RefreshCw className="mr-2 h-4 w-4 animate-spin" />Importieren...</> : <><CloudDownload className="mr-2 h-4 w-4" />Importieren</>}
                      </Button>
                    </div>
                  </form>
                </Form>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
