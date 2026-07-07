import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useListBuchungskonten, getListBuchungskontenQueryKey,
  useCreateBuchungskonto, useUpdateBuchungskonto, useDeleteBuchungskonto,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { BookMarked, Trash2, Plus, Pencil } from "lucide-react";

const schema = z.object({
  nummer: z.string().min(1, "Kontonummer ist erforderlich"),
  bezeichnung: z.string().min(1, "Bezeichnung ist erforderlich"),
});

type FormValues = z.infer<typeof schema>;

type Konto = { id: number; nummer: string; bezeichnung: string };

export default function Buchungskonten() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingKonto, setEditingKonto] = useState<Konto | null>(null);

  const { data: konten, isLoading } = useListBuchungskonten({
    query: { queryKey: getListBuchungskontenQueryKey() },
  });

  const createKonto = useCreateBuchungskonto();
  const updateKonto = useUpdateBuchungskonto();
  const deleteKonto = useDeleteBuchungskonto();

  const createForm = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { nummer: "", bezeichnung: "" },
  });

  const editForm = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { nummer: "", bezeichnung: "" },
  });

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    try {
      await createKonto.mutateAsync({ data });
      toast({ title: "Buchungskonto angelegt" });
      createForm.reset();
      queryClient.invalidateQueries({ queryKey: getListBuchungskontenQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Konto konnte nicht angelegt werden.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEdit = (konto: Konto) => {
    setEditingKonto(konto);
    editForm.reset({ nummer: konto.nummer, bezeichnung: konto.bezeichnung });
  };

  const onEditSubmit = async (data: FormValues) => {
    if (!editingKonto) return;
    try {
      await updateKonto.mutateAsync({ id: editingKonto.id, data });
      toast({ title: "Buchungskonto aktualisiert" });
      setEditingKonto(null);
      queryClient.invalidateQueries({ queryKey: getListBuchungskontenQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Konto konnte nicht gespeichert werden.", variant: "destructive" });
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteKonto.mutateAsync({ id });
      toast({ title: "Buchungskonto gelöscht" });
      queryClient.invalidateQueries({ queryKey: getListBuchungskontenQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Konto konnte nicht gelöscht werden.", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Buchungskonten</h1>
        <p className="text-muted-foreground mt-1">Verwalten Sie Ihre Buchungskonten für die Buchungsmaske.</p>
      </div>

      {/* Create form */}
      <Card className="shadow-sm border-border border-l-4 border-l-primary">
        <CardContent className="p-4">
          <p className="text-sm font-semibold text-foreground mb-4">Neues Konto anlegen</p>
          <Form {...createForm}>
            <form onSubmit={createForm.handleSubmit(onSubmit)}>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-end">
                <FormField
                  control={createForm.control}
                  name="nummer"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Kontonummer</FormLabel>
                      <FormControl>
                        <Input placeholder="z.B. 4200" className="h-9 font-mono" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={createForm.control}
                  name="bezeichnung"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Bezeichnung</FormLabel>
                      <FormControl>
                        <Input placeholder="z.B. Bürokosten" className="h-9" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" size="sm" disabled={isSubmitting} className="h-9">
                  <Plus className="mr-2 h-4 w-4" />
                  {isSubmitting ? "Speichern..." : "Konto anlegen"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* List */}
      <Card className="shadow-sm border-border">
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4 space-y-2">
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
            </div>
          ) : !konten?.length ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <BookMarked className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-medium text-foreground">Keine Buchungskonten vorhanden</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Legen Sie Ihr erstes Buchungskonto über das Formular oben an.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {konten.map((konto) => (
                <div
                  key={konto.id}
                  className="flex items-center gap-4 px-4 py-3 hover:bg-muted/30 transition-colors group"
                >
                  <span className="font-mono text-sm font-semibold text-foreground w-16 shrink-0">
                    {konto.nummer}
                  </span>
                  <span className="flex-1 text-sm text-foreground">{konto.bezeichnung}</span>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <Button
                      variant="ghost" size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      onClick={() => openEdit(konto)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost" size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Buchungskonto löschen?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Das Konto <strong>{konto.nummer} – {konto.bezeichnung}</strong> wird gelöscht. Bestehende Buchungen bleiben erhalten — das Konto wird dort nur entfernt.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                          <AlertDialogAction
                            onClick={() => handleDelete(konto.id)}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                          >
                            Löschen
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Dialog */}
      <Dialog open={!!editingKonto} onOpenChange={(open) => { if (!open) setEditingKonto(null); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Buchungskonto bearbeiten</DialogTitle>
          </DialogHeader>
          <Form {...editForm}>
            <form onSubmit={editForm.handleSubmit(onEditSubmit)} className="space-y-4 pt-1">
              <FormField
                control={editForm.control}
                name="nummer"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Kontonummer</FormLabel>
                    <FormControl>
                      <Input className="font-mono" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editForm.control}
                name="bezeichnung"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Bezeichnung</FormLabel>
                    <FormControl>
                      <Input {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditingKonto(null)}>
                  Abbrechen
                </Button>
                <Button type="submit" disabled={updateKonto.isPending}>
                  {updateKonto.isPending ? "Speichern..." : "Speichern"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
