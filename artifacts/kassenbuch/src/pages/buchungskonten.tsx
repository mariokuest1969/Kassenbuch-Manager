import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useListBuchungskonten, getListBuchungskontenQueryKey,
  useCreateBuchungskonto, useDeleteBuchungskonto,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { BookMarked, Trash2, Plus } from "lucide-react";

const schema = z.object({
  nummer: z.string().min(1, "Kontonummer ist erforderlich"),
  bezeichnung: z.string().min(1, "Bezeichnung ist erforderlich"),
});

type FormValues = z.infer<typeof schema>;

export default function Buchungskonten() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: konten, isLoading } = useListBuchungskonten({
    query: { queryKey: getListBuchungskontenQueryKey() },
  });

  const createKonto = useCreateBuchungskonto();
  const deleteKonto = useDeleteBuchungskonto();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { nummer: "", bezeichnung: "" },
  });

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    try {
      await createKonto.mutateAsync({ data });
      toast({ title: "Buchungskonto angelegt" });
      form.reset();
      queryClient.invalidateQueries({ queryKey: getListBuchungskontenQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Konto konnte nicht angelegt werden.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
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
    <div className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Buchungskonten</h1>
        <p className="text-muted-foreground mt-1">Verwalten Sie Ihre Buchungskonten für die Buchungsmaske.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="shadow-sm border-border">
          <CardHeader>
            <CardTitle className="text-base">Neues Konto anlegen</CardTitle>
            <CardDescription>Kontonummer und Bezeichnung eingeben</CardDescription>
          </CardHeader>
          <CardContent>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="nummer"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Kontonummer</FormLabel>
                      <FormControl>
                        <Input placeholder="z. B. 4200" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="bezeichnung"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Bezeichnung</FormLabel>
                      <FormControl>
                        <Input placeholder="z. B. Bürokosten" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={isSubmitting}>
                  <Plus className="mr-2 h-4 w-4" />
                  {isSubmitting ? "Speichern..." : "Konto anlegen"}
                </Button>
              </form>
            </Form>
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          <Card className="shadow-sm border-border">
            <CardHeader>
              <CardTitle className="text-base">Vorhandene Konten</CardTitle>
              <CardDescription>{konten?.length ?? 0} Konto{konten?.length !== 1 ? "n" : ""} angelegt</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-4 space-y-2">
                  {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
                </div>
              ) : !konten?.length ? (
                <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-3">
                  <BookMarked className="h-10 w-10 opacity-30" />
                  <p className="text-sm">Noch keine Buchungskonten angelegt</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {konten.map((konto) => (
                    <div key={konto.id} className="flex items-center gap-4 px-4 py-3 hover:bg-muted/30 transition-colors group">
                      <span className="font-mono text-sm font-semibold text-foreground w-16 shrink-0">{konto.nummer}</span>
                      <span className="flex-1 text-sm text-foreground">{konto.bezeichnung}</span>
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Buchungskonto löschen?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Das Konto <strong>{konto.nummer} – {konto.bezeichnung}</strong> wird gelöscht. Buchungen, die dieses Konto verwenden, werden nicht gelöscht — das Konto wird dort nur entfernt.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(konto.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                              Löschen
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
