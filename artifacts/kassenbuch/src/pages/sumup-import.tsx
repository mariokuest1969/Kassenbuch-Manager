import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListKategorien, getListKategorienQueryKey, useListBuchungskonten, getListBuchungskontenQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { CreditCard, RefreshCw, Check, Undo2, AlertCircle, CalendarDays } from "lucide-react";
import { cn, formatCurrency, formatDate } from "@/lib/utils";

const BASE = import.meta.env.BASE_URL ?? "/";

interface Tagessumme {
  date: string;
  total: number;
  count: number;
  cardTypes: Record<string, number>;
}

async function apiCall(path: string, method: "GET" | "POST", body?: unknown) {
  const url = `${BASE}api/sumup${path}`;
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Unbekannter Fehler");
  return json;
}

export default function SumupImport() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const heute = new Date().toISOString().slice(0, 10);
  const erstesDesMon = heute.slice(0, 8) + "01";

  const [von, setVon] = useState(erstesDesMon);
  const [bis, setBis] = useState(heute);
  const [loading, setLoading] = useState(false);
  const [tage, setTage] = useState<Tagessumme[] | null>(null);
  const [gesamt, setGesamt] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [kategorieId, setKategorieId] = useState<number | null>(null);
  const [buchungskontoId, setBuchungskontoId] = useState<number | null>(null);
  const [defaultsApplied, setDefaultsApplied] = useState(false);
  const [importing, setImporting] = useState(false);
  const [lastBatch, setLastBatch] = useState<string | null>(null);
  const [undoing, setUndoing] = useState(false);

  const { data: kategorien } = useListKategorien({ query: { queryKey: getListKategorienQueryKey() } });
  const { data: buchungskonten } = useListBuchungskonten({ query: { queryKey: getListBuchungskontenQueryKey() } });
  const einnahmeKategorien = kategorien?.filter(k => k.typ === "einnahme" || k.typ === "beide") ?? [];

  // Auto-select defaults once data has loaded
  useEffect(() => {
    if (defaultsApplied) return;
    const kat = kategorien?.find(k => k.name === "Geldtransit SumUp");
    const kto = buchungskonten?.find(k => k.nummer === "136000");
    if (kat || kto) {
      if (kat) setKategorieId(kat.id);
      if (kto) setBuchungskontoId(kto.id);
      setDefaultsApplied(true);
    }
  }, [kategorien, buchungskonten, defaultsApplied]);

  const handleLaden = async () => {
    setLoading(true);
    setTage(null);
    setSelected(new Set());
    setLastBatch(null);
    try {
      const data = await apiCall(`/transactions?von=${von}&bis=${bis}`, "GET");
      setTage(data.tage);
      setGesamt(data.gesamt);
      // Pre-select all days
      setSelected(new Set((data.tage as Tagessumme[]).map(t => t.date)));
    } catch (err: any) {
      toast({ title: "Fehler beim Laden", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const toggleDay = (date: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date); else next.add(date);
      return next;
    });
  };

  const toggleAll = () => {
    if (!tage) return;
    if (selected.size === tage.length) setSelected(new Set());
    else setSelected(new Set(tage.map(t => t.date)));
  };

  const selectedTage = tage?.filter(t => selected.has(t.date)) ?? [];
  const selectedTotal = selectedTage.reduce((s, t) => s + t.total, 0);

  const handleImport = async () => {
    if (selectedTage.length === 0) return;
    setImporting(true);
    const batch = crypto.randomUUID();
    try {
      const result = await apiCall("/import", "POST", {
        tage: selectedTage,
        kategorieId,
        buchungskontoId,
        importBatch: batch,
      });
      setLastBatch(batch);
      toast({ title: `${result.imported} Tag(e) importiert`, description: `${formatCurrency(selectedTotal)} als Einnahmen gebucht.` });
      queryClient.invalidateQueries({ queryKey: getListKategorienQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["/api/saldo"] });
      queryClient.invalidateQueries({ queryKey: ["/api/statistik"] });
      // Remove imported days from selection
      setSelected(new Set());
      setTage(prev => prev?.filter(t => !selected.has(t.date)) ?? null);
    } catch (err: any) {
      toast({ title: "Import fehlgeschlagen", description: err.message, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  const handleUndo = async () => {
    if (!lastBatch) return;
    setUndoing(true);
    try {
      const res = await fetch(`${BASE}api/buchungen/batch/${lastBatch}`, { method: "DELETE" });
      const json = await res.json();
      setLastBatch(null);
      toast({ title: "Import rückgängig", description: `${json.deleted} Buchung(en) gelöscht.` });
      queryClient.invalidateQueries({ queryKey: ["/api/saldo"] });
      queryClient.invalidateQueries({ queryKey: ["/api/statistik"] });
    } catch (err: any) {
      toast({ title: "Fehler", description: err.message, variant: "destructive" });
    } finally {
      setUndoing(false);
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">SumUp Import</h1>
        <p className="text-muted-foreground mt-1">Tägliche Kartenumsätze aus SumUp als Einnahmen importieren.</p>
      </div>

      {/* Step 1: Date range */}
      <Card className="shadow-sm border-border border-l-4 border-l-primary">
        <CardContent className="p-4">
          <p className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            Schritt 1: Zeitraum wählen
          </p>
          <div className="flex flex-wrap gap-3 items-end">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Von</label>
              <Input type="date" className="h-9 w-40" value={von} onChange={e => setVon(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground">Bis</label>
              <Input type="date" className="h-9 w-40" value={bis} onChange={e => setBis(e.target.value)} />
            </div>
            <Button type="button" size="sm" className="h-9" onClick={handleLaden} disabled={loading}>
              {loading
                ? <><RefreshCw className="mr-2 h-4 w-4 animate-spin" />Laden…</>
                : <><CreditCard className="mr-2 h-4 w-4" />Umsätze abrufen</>}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Loading skeleton */}
      {loading && (
        <Card className="shadow-sm border-border">
          <CardContent className="p-4 space-y-2">
            {[...Array(5)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
          </CardContent>
        </Card>
      )}

      {/* Step 2: Daily results */}
      {tage !== null && !loading && (
        <Card className="shadow-sm border-border">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary" />
                Schritt 2: Tage auswählen
              </p>
              <span className="text-xs text-muted-foreground">
                Gesamt im Zeitraum: <span className="font-semibold text-foreground">{formatCurrency(gesamt)}</span>
              </span>
            </div>

            {tage.length === 0 ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
                <AlertCircle className="h-4 w-4" />
                Keine Kartenumsätze in diesem Zeitraum gefunden.
              </div>
            ) : (
              <>
                {/* Select all row */}
                <div className="flex items-center gap-3 px-3 py-2 mb-1 rounded-md bg-muted/30">
                  <Checkbox
                    id="select-all"
                    checked={selected.size === tage.length && tage.length > 0}
                    onCheckedChange={toggleAll}
                  />
                  <label htmlFor="select-all" className="text-xs font-medium cursor-pointer select-none flex-1">
                    Alle auswählen ({tage.length} Tage)
                  </label>
                  <span className="text-xs text-muted-foreground">
                    {selected.size > 0 && `${selected.size} ausgewählt · ${formatCurrency(selectedTotal)}`}
                  </span>
                </div>

                <div className="divide-y divide-border rounded-md border border-border overflow-hidden">
                  {tage.map((tag) => {
                    const isSelected = selected.has(tag.date);
                    const cardTypeSummary = Object.entries(tag.cardTypes)
                      .map(([t, n]) => `${n}× ${t}`)
                      .join(", ");
                    return (
                      <div
                        key={tag.date}
                        onClick={() => toggleDay(tag.date)}
                        className={cn(
                          "flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors hover:bg-muted/40",
                          isSelected && "bg-primary/5"
                        )}
                      >
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleDay(tag.date)}
                          onClick={e => e.stopPropagation()}
                        />
                        <span className="text-sm font-medium w-28 shrink-0">{formatDate(tag.date)}</span>
                        <span className="text-xs text-muted-foreground flex-1">{tag.count} Transaktion(en) · {cardTypeSummary}</span>
                        <span className="text-sm font-semibold text-[#16a34a] shrink-0">+{formatCurrency(tag.total)}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Step 3: Import settings */}
      {tage !== null && !loading && tage.length > 0 && (
        <Card className="shadow-sm border-border border-l-4 border-l-primary">
          <CardContent className="p-4">
            <p className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
              <Check className="h-4 w-4 text-primary" />
              Schritt 3: Als Buchungen speichern
            </p>

            {lastBatch && (
              <div className="flex items-center gap-3 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 mb-4">
                <span className="text-sm text-destructive flex-1">Fehler beim Import? Letzten Import rückgängig machen.</span>
                <Button type="button" variant="destructive" size="sm" className="h-7 text-xs" disabled={undoing} onClick={handleUndo}>
                  {undoing ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <><Undo2 className="h-3.5 w-3.5 mr-1" />Rückgängig</>}
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground">Kategorie</label>
                <Select
                  value={kategorieId?.toString() ?? "none"}
                  onValueChange={v => setKategorieId(v === "none" ? null : parseInt(v))}
                >
                  <SelectTrigger className="h-9"><SelectValue placeholder="Keine" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Keine Kategorie</SelectItem>
                    {einnahmeKategorien.map(k => (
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

              <div className="flex flex-col gap-1">
                <label className="text-xs text-muted-foreground">Buchungskonto</label>
                <Select
                  value={buchungskontoId?.toString() ?? "none"}
                  onValueChange={v => setBuchungskontoId(v === "none" ? null : parseInt(v))}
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

              <Button
                size="sm" className="h-9"
                disabled={selectedTage.length === 0 || importing}
                onClick={handleImport}
              >
                {importing
                  ? <><RefreshCw className="mr-2 h-4 w-4 animate-spin" />Importieren…</>
                  : <><CreditCard className="mr-2 h-4 w-4" />{selectedTage.length} Tag(e) importieren · {formatCurrency(selectedTotal)}</>}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
