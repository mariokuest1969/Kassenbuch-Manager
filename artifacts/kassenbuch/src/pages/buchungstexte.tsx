import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useListBuchungstexte, getListBuchungstexteQueryKey,
  useCreateBuchungstext, useDeleteBuchungstext,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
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
import { BookText, Trash2, Plus } from "lucide-react";

const schema = z.object({
  text: z.string().min(1, "Text ist erforderlich"),
});
type FormValues = z.infer<typeof schema>;

export default function Buchungstexte() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: buchungstexte, isLoading } = useListBuchungstexte({
    query: { queryKey: getListBuchungstexteQueryKey() },
  });

  const createBuchungstext = useCreateBuchungstext();
  const deleteBuchungstext = useDeleteBuchungstext();

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { text: "" },
  });

  const onSubmit = async (data: FormValues) => {
    setIsSubmitting(true);
    try {
      await createBuchungstext.mutateAsync({ data });
      toast({ title: "Buchungstext gespeichert" });
      form.reset();
      queryClient.invalidateQueries({ queryKey: getListBuchungstexteQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Text existiert bereits oder konnte nicht gespeichert werden.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteBuchungstext.mutateAsync({ id });
      toast({ title: "Buchungstext gelöscht" });
      queryClient.invalidateQueries({ queryKey: getListBuchungstexteQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Text konnte nicht gelöscht werden.", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Buchungstexte</h1>
        <p className="text-muted-foreground mt-1">
          Verwalten Sie Standard-Buchungstexte, die in der Buchungsmaske als Vorschläge erscheinen.
        </p>
      </div>

      {/* Inline form */}
      <Card className="shadow-sm border-border border-l-4 border-l-primary">
        <CardContent className="p-4">
          <p className="text-sm font-semibold text-foreground mb-4">Neuen Buchungstext anlegen</p>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <div className="flex gap-3 items-end">
                <FormField
                  control={form.control}
                  name="text"
                  render={({ field }) => (
                    <FormItem className="flex-1">
                      <FormLabel className="text-xs">Text</FormLabel>
                      <FormControl>
                        <Input placeholder="z.B. Miete, Telefonrechnung, Lohn..." className="h-9" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" size="sm" disabled={isSubmitting} className="h-9 shrink-0">
                  <Plus className="mr-2 h-4 w-4" />
                  {isSubmitting ? "Speichern..." : "Hinzufügen"}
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
          ) : !buchungstexte?.length ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <BookText className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-medium text-foreground">Keine Buchungstexte vorhanden</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Legen Sie Standard-Texte an oder speichern Sie in der Buchungsmaske einen Text mit dem Lesezeichen-Symbol.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border">
              {buchungstexte.map((bt) => (
                <div
                  key={bt.id}
                  className="flex items-center gap-4 px-4 py-3 hover:bg-muted/30 transition-colors group"
                >
                  <span className="flex-1 text-sm text-foreground">{bt.text}</span>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="ghost" size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Buchungstext löschen?</AlertDialogTitle>
                        <AlertDialogDescription>
                          „{bt.text}" wird aus den Vorschlägen entfernt. Bestehende Buchungen bleiben unverändert.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(bt.id)}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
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
  );
}
