import { useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { 
  useListBuchungen, getListBuchungenQueryKey,
  useListKategorien, getListKategorienQueryKey,
  useListBuchungskonten, getListBuchungskontenQueryKey,
  useCreateBuchung, useUpdateBuchung, useDeleteBuchung
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useToast } from "@/hooks/use-toast";
import {
  Receipt, Search, Filter, Plus, Pencil, Trash2,
  ArrowUpRight, ArrowDownRight, MessageSquare,
  Download, Printer, FileText, X, Check,
} from "lucide-react";
import { exportCsv, exportPdf, printBuchungen } from "@/lib/export";
import { cn, formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

const buchungSchema = z.object({
  datum: z.string(),
  beschreibung: z.string().min(1, "Beschreibung ist erforderlich"),
  betrag: z.coerce.number().positive("Betrag muss größer als 0 sein"),
  typ: z.enum(["einnahme", "ausgabe"]),
  kategorieId: z.number().nullable().optional(),
  buchungskontoId: z.number().nullable().optional(),
  notiz: z.string().nullable().optional(),
});

type BuchungFormValues = z.infer<typeof buchungSchema>;

export default function Buchungen() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const formCardRef = useRef<HTMLDivElement>(null);

  // Filters
  const [typFilter, setTypFilter] = useState<"einnahme" | "ausgabe" | "alle">("alle");
  const [kategorieFilter, setKategorieFilter] = useState<string>("alle");
  const [search, setSearch] = useState("");

  // Inline form state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeleteId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Queries
  const { data: kategorien } = useListKategorien({
    query: { queryKey: getListKategorienQueryKey() }
  });
  const { data: buchungskonten } = useListBuchungskonten({
    query: { queryKey: getListBuchungskontenQueryKey() }
  });

  const queryParams = {
    ...(typFilter !== "alle" && { typ: typFilter }),
    ...(kategorieFilter !== "alle" && { kategorieId: parseInt(kategorieFilter) }),
    ...(search.trim() !== "" && { suche: search }),
  };

  const { data: buchungen, isLoading } = useListBuchungen(
    // @ts-ignore
    queryParams,
    // @ts-ignore
    { query: { queryKey: getListBuchungenQueryKey(queryParams) } }
  );

  const createBuchung = useCreateBuchung();
  const updateBuchung = useUpdateBuchung();
  const deleteBuchung = useDeleteBuchung();

  const form = useForm<BuchungFormValues>({
    resolver: zodResolver(buchungSchema),
    defaultValues: {
      datum: new Date().toISOString().split("T")[0],
      beschreibung: "",
      betrag: 0,
      typ: "ausgabe",
      kategorieId: null,
      buchungskontoId: null,
      notiz: "",
    },
  });

  const typWatch = form.watch("typ");
  const relevantKategorien = kategorien?.filter(k => k.typ === typWatch || k.typ === "beide") || [];

  // Unique descriptions from existing buchungen for autocomplete
  const beschreibungVorschlaege = Array.from(
    new Set((buchungen ?? []).map((b) => b.beschreibung).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "de"));

  // Lookup map: description → most-recently-used {typ, kategorieId, buchungskontoId}
  // buchungen are sorted newest-first from the API, so first hit = most recent
  const beschreibungLookup = useMemo(() => {
    const map = new Map<string, { typ: "einnahme" | "ausgabe"; kategorieId: number | null; buchungskontoId: number | null }>();
    for (const b of (buchungen ?? [])) {
      if (!map.has(b.beschreibung)) {
        map.set(b.beschreibung, {
          typ: b.typ as "einnahme" | "ausgabe",
          kategorieId: b.kategorieId ?? null,
          buchungskontoId: b.buchungskontoId ?? null,
        });
      }
    }
    return map;
  }, [buchungen]);

  // Auto-fill Typ, Kategorie, Buchungskonto when a known description is selected
  const beschreibungWatch = form.watch("beschreibung");
  useEffect(() => {
    if (!isFormOpen || editingId) return; // only for new bookings
    const match = beschreibungLookup.get(beschreibungWatch);
    if (match) {
      form.setValue("typ", match.typ);
      form.setValue("kategorieId", match.kategorieId);
      form.setValue("buchungskontoId", match.buchungskontoId);
    }
  }, [beschreibungWatch, beschreibungLookup, isFormOpen, editingId]);

  // Scroll form into view whenever it opens
  useEffect(() => {
    if (isFormOpen) {
      setTimeout(() => formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
    }
  }, [isFormOpen]);

  const handleOpenAdd = () => {
    form.reset({
      datum: new Date().toISOString().split("T")[0],
      beschreibung: "",
      betrag: 0,
      typ: "ausgabe",
      kategorieId: null,
      buchungskontoId: null,
      notiz: "",
    });
    setEditingId(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (buchung: any) => {
    form.reset({
      datum: buchung.datum,
      beschreibung: buchung.beschreibung,
      betrag: buchung.betrag,
      typ: buchung.typ,
      kategorieId: buchung.kategorieId,
      buchungskontoId: buchung.buchungskontoId ?? null,
      notiz: buchung.notiz || "",
    });
    setEditingId(buchung.id);
    setIsFormOpen(true);
  };

  const handleCancel = () => {
    setIsFormOpen(false);
    setEditingId(null);
  };

  const onSubmit = async (data: BuchungFormValues) => {
    setIsSubmitting(true);
    try {
      if (editingId) {
        await updateBuchung.mutateAsync({ id: editingId, data });
        toast({ title: "Buchung aktualisiert", description: "Die Änderung wurde gespeichert." });
      } else {
        await createBuchung.mutateAsync({ data });
        toast({ title: "Buchung erstellt", description: "Die neue Buchung wurde angelegt." });
      }
      setIsFormOpen(false);
      setEditingId(null);
      // @ts-ignore
      queryClient.invalidateQueries({ queryKey: getListBuchungenQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["/api/saldo"] });
      queryClient.invalidateQueries({ queryKey: ["/api/statistik"] });
    } catch {
      toast({ title: "Fehler", description: "Ein Fehler ist aufgetreten.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const getExportRows = () =>
    (buchungen ?? []).map((b) => ({
      datum: b.datum,
      beschreibung: b.beschreibung,
      typ: b.typ,
      betrag: b.betrag,
      kategorieName: b.kategorieName,
      buchungskontoNummer: b.buchungskontoNummer,
      buchungskontoBezeichnung: b.buchungskontoBezeichnung,
      notiz: b.notiz,
    }));

  const handleDelete = async () => {
    if (!deletingId) return;
    try {
      await deleteBuchung.mutateAsync({ id: deletingId });
      toast({ title: "Buchung gelöscht", description: "Die Buchung wurde erfolgreich entfernt." });
      // @ts-ignore
      queryClient.invalidateQueries({ queryKey: getListBuchungenQueryKey() });
      queryClient.invalidateQueries({ queryKey: ["/api/saldo"] });
      queryClient.invalidateQueries({ queryKey: ["/api/statistik"] });
    } catch {
      toast({ title: "Fehler", description: "Buchung konnte nicht gelöscht werden.", variant: "destructive" });
    } finally {
      setDeleteId(null);
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Buchungen</h1>
          <p className="text-muted-foreground mt-1">Verwalten Sie hier alle Einnahmen und Ausgaben.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={() => printBuchungen(getExportRows())}>
            <Printer className="mr-2 h-4 w-4" />Drucken
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportCsv(getExportRows())}>
            <Download className="mr-2 h-4 w-4" />CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportPdf(getExportRows())}>
            <FileText className="mr-2 h-4 w-4" />PDF
          </Button>
          <Button size="sm" onClick={isFormOpen && !editingId ? handleCancel : handleOpenAdd} className="shrink-0">
            {isFormOpen && !editingId ? (
              <><X className="mr-2 h-4 w-4" />Abbrechen</>
            ) : (
              <><Plus className="mr-2 h-4 w-4" />Neue Buchung</>
            )}
          </Button>
        </div>
      </div>

      {/* ── Inline form ── */}
      {isFormOpen && (
        <Card ref={formCardRef} className="shadow-sm border-border border-l-4 border-l-primary">
          <CardContent className="p-4">
            <p className="text-sm font-semibold text-foreground mb-4">
              {editingId ? "Buchung bearbeiten" : "Neue Buchung"}
            </p>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)}>
                <datalist id="beschreibung-vorschlaege">
                  {beschreibungVorschlaege.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
                {/* Row 1: Typ | Datum | Betrag */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                  <FormField
                    control={form.control}
                    name="typ"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Typ</FormLabel>
                        <Select onValueChange={(v) => { field.onChange(v); form.setValue("kategorieId", null); }} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-9">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="einnahme">Einnahme</SelectItem>
                            <SelectItem value="ausgabe">Ausgabe</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="datum"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Datum</FormLabel>
                        <FormControl>
                          <Input type="date" className="h-9" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="betrag"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Betrag (€)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.01" min="0.01" className="h-9" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="beschreibung"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Beschreibung</FormLabel>
                        <FormControl>
                          <Input placeholder="Bezeichnung..." className="h-9" list="beschreibung-vorschlaege" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                {/* Row 2: Kategorie | Buchungskonto | Notiz | Buttons */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                  <FormField
                    control={form.control}
                    name="kategorieId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Kategorie</FormLabel>
                        <Select
                          onValueChange={(v) => field.onChange(v === "none" ? null : parseInt(v))}
                          value={field.value?.toString() || "none"}
                        >
                          <FormControl>
                            <SelectTrigger className="h-9">
                              <SelectValue placeholder="Keine" />
                            </SelectTrigger>
                          </FormControl>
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
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="buchungskontoId"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Buchungskonto</FormLabel>
                        <Select
                          onValueChange={(v) => field.onChange(v === "none" ? null : parseInt(v))}
                          value={field.value?.toString() ?? "none"}
                        >
                          <FormControl>
                            <SelectTrigger className="h-9">
                              <SelectValue placeholder="Keines" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="none">Kein Buchungskonto</SelectItem>
                            {buchungskonten?.map((k) => (
                              <SelectItem key={k.id} value={k.id.toString()}>
                                <span className="font-mono mr-2">{k.nummer}</span>{k.bezeichnung}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="notiz"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-xs">Notiz</FormLabel>
                        <FormControl>
                          <Input placeholder="Optional..." className="h-9" {...field} value={field.value || ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="flex gap-2 justify-end">
                    <Button type="button" variant="outline" size="sm" onClick={handleCancel} className="h-9">
                      <X className="h-4 w-4" />
                    </Button>
                    <Button type="submit" size="sm" disabled={isSubmitting} className="h-9 flex-1">
                      <Check className="mr-1 h-4 w-4" />
                      {isSubmitting ? "..." : "Speichern"}
                    </Button>
                  </div>
                </div>
              </form>
            </Form>
          </CardContent>
        </Card>
      )}

      {/* ── List card ── */}
      <Card className="shadow-sm border-border">
        {/* Filters */}
        <div className="p-4 border-b border-border bg-muted/20 flex flex-col md:flex-row gap-4 items-center">
          <div className="relative w-full md:max-w-xs">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Suchen..."
              className="pl-9 bg-background"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex w-full md:w-auto gap-2 items-center flex-wrap md:flex-nowrap">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground hidden md:block" />
              <Select value={typFilter} onValueChange={(v: any) => setTypFilter(v)}>
                <SelectTrigger className="w-[140px] bg-background">
                  <SelectValue placeholder="Typ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alle">Alle Typen</SelectItem>
                  <SelectItem value="einnahme">Nur Einnahmen</SelectItem>
                  <SelectItem value="ausgabe">Nur Ausgaben</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Select value={kategorieFilter} onValueChange={setKategorieFilter}>
              <SelectTrigger className="w-[160px] bg-background">
                <SelectValue placeholder="Kategorie" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="alle">Alle Kategorien</SelectItem>
                {kategorien?.map(k => (
                  <SelectItem key={k.id} value={k.id.toString()}>{k.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Rows */}
        <CardContent className="p-0">
          {isLoading ? (
            <div className="divide-y divide-border">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="p-4 flex items-center justify-between">
                  <div className="flex gap-4 items-center">
                    <Skeleton className="h-10 w-10 rounded-full" />
                    <div className="space-y-2">
                      <Skeleton className="h-5 w-40" />
                      <Skeleton className="h-4 w-24" />
                    </div>
                  </div>
                  <Skeleton className="h-6 w-20" />
                </div>
              ))}
            </div>
          ) : buchungen && buchungen.length > 0 ? (
            <div className="divide-y divide-border">
              {buchungen.map((buchung) => {
                const isEinnahme = buchung.typ === "einnahme";
                const isEditing = editingId === buchung.id && isFormOpen;
                return (
                  <div
                    key={buchung.id}
                    className={cn(
                      "px-4 py-2 flex items-center gap-3 hover:bg-muted/30 transition-colors group",
                      isEditing && "bg-primary/5"
                    )}
                  >
                    <div className={cn(
                      "flex h-6 w-6 items-center justify-center rounded-full shrink-0",
                      isEinnahme ? "bg-[#16a34a]/10 text-[#16a34a]" : "bg-[#dc2626]/10 text-[#dc2626]"
                    )}>
                      {isEinnahme
                        ? <ArrowUpRight className="h-3.5 w-3.5" />
                        : <ArrowDownRight className="h-3.5 w-3.5" />}
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0 w-20">{formatDate(buchung.datum)}</span>
                    <span className="font-medium text-foreground truncate flex-1">{buchung.beschreibung}</span>
                    {buchung.kategorieName && (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground shrink-0">
                        {buchung.kategoriefarbe && (
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: buchung.kategoriefarbe }} />
                        )}
                        {buchung.kategorieName}
                      </span>
                    )}
                    {buchung.notiz && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <MessageSquare className="h-3.5 w-3.5 text-muted-foreground hover:text-foreground cursor-pointer shrink-0" />
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-3 max-w-xs text-sm">
                          {buchung.notiz}
                        </PopoverContent>
                      </Popover>
                    )}
                    <span className={cn(
                      "font-semibold whitespace-nowrap shrink-0 w-28 text-right",
                      isEinnahme ? "text-[#16a34a]" : "text-[#dc2626]"
                    )}>
                      {isEinnahme ? "+" : "-"}{formatCurrency(buchung.betrag)}
                    </span>
                    <div className="flex items-center opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <Button
                        variant="ghost" size="icon"
                        className={cn("h-7 w-7 text-muted-foreground", isEditing && "text-primary")}
                        onClick={() => isEditing ? handleCancel() : handleOpenEdit(buchung)}
                      >
                        {isEditing ? <X className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
                      </Button>
                      <Button
                        variant="ghost" size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteId(buchung.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Receipt className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-medium text-foreground">Keine Buchungen gefunden</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Versuchen Sie, die Filter anzupassen oder erstellen Sie eine neue Buchung.
              </p>
              <Button
                variant="outline" className="mt-4"
                onClick={() => { setTypFilter("alle"); setKategorieFilter("alle"); setSearch(""); }}
              >
                Filter zurücksetzen
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete confirmation */}
      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Buchung löschen?</AlertDialogTitle>
            <AlertDialogDescription>
              Sind Sie sicher, dass Sie diese Buchung unwiderruflich löschen möchten?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Löschen
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
