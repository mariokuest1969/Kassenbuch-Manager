import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  useListKategorien, getListKategorienQueryKey,
  useCreateKategorie, useDeleteKategorie,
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Tags, Trash2, Plus, ArrowUpRight, ArrowDownRight, ArrowRightLeft } from "lucide-react";

const kategorieSchema = z.object({
  name: z.string().min(1, "Name ist erforderlich"),
  typ: z.enum(["einnahme", "ausgabe", "beide"]),
  farbe: z.string().regex(/^#[0-9A-Fa-f]{6}$/i, "Gültiger Hex-Farbcode erforderlich"),
});

type KategorieFormValues = z.infer<typeof kategorieSchema>;

const getTypIcon = (typ: string) => {
  if (typ === "einnahme") return <ArrowUpRight className="h-3 w-3 mr-1" />;
  if (typ === "ausgabe") return <ArrowDownRight className="h-3 w-3 mr-1" />;
  return <ArrowRightLeft className="h-3 w-3 mr-1" />;
};
const getTypLabel = (typ: string) =>
  typ === "einnahme" ? "Einnahme" : typ === "ausgabe" ? "Ausgabe" : "Beide";

export default function Kategorien() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: kategorien, isLoading } = useListKategorien({
    query: { queryKey: getListKategorienQueryKey() },
  });

  const createKategorie = useCreateKategorie();
  const deleteKategorie = useDeleteKategorie();

  const form = useForm<KategorieFormValues>({
    resolver: zodResolver(kategorieSchema),
    defaultValues: { name: "", typ: "ausgabe", farbe: "#dc2626" },
  });

  const farbe = form.watch("farbe");

  const onSubmit = async (data: KategorieFormValues) => {
    setIsSubmitting(true);
    try {
      await createKategorie.mutateAsync({ data });
      toast({ title: "Kategorie erstellt" });
      form.reset({ name: "", typ: "ausgabe", farbe: "#dc2626" });
      queryClient.invalidateQueries({ queryKey: getListKategorienQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Kategorie konnte nicht erstellt werden.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteKategorie.mutateAsync({ id });
      toast({ title: "Kategorie gelöscht" });
      queryClient.invalidateQueries({ queryKey: getListKategorienQueryKey() });
    } catch {
      toast({ title: "Fehler", description: "Kategorie konnte nicht gelöscht werden. Möglicherweise wird sie noch verwendet.", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4 pb-20 md:pb-0">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Kategorien</h1>
        <p className="text-muted-foreground mt-1">Verwalten Sie Ihre Kategorien für Einnahmen und Ausgaben.</p>
      </div>

      {/* Inline form */}
      <Card className="shadow-sm border-border border-l-4 border-l-primary">
        <CardContent className="p-4">
          <p className="text-sm font-semibold text-foreground mb-4">Neue Kategorie</p>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Name</FormLabel>
                      <FormControl>
                        <Input placeholder="z.B. Büromaterial" className="h-9" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="typ"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Typ</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="h-9">
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="einnahme">Einnahme</SelectItem>
                          <SelectItem value="ausgabe">Ausgabe</SelectItem>
                          <SelectItem value="beide">Beide (Flexibel)</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="farbe"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-xs">Farbe</FormLabel>
                      <div className="flex gap-2 items-center">
                        <input
                          type="color"
                          value={field.value}
                          onChange={(e) => field.onChange(e.target.value)}
                          className="h-9 w-10 cursor-pointer rounded border border-input bg-background p-0.5 shrink-0"
                        />
                        <FormControl>
                          <Input
                            className="h-9 flex-1 font-mono uppercase"
                            placeholder="#000000"
                            {...field}
                          />
                        </FormControl>
                      </div>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" size="sm" disabled={isSubmitting} className="h-9">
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
              {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
            </div>
          ) : kategorien && kategorien.length > 0 ? (
            <div className="divide-y divide-border">
              {kategorien.map((kat) => (
                <div
                  key={kat.id}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-muted/30 transition-colors group"
                >
                  <div
                    className="w-3.5 h-3.5 rounded-full border border-border/50 shrink-0"
                    style={{ backgroundColor: kat.farbe }}
                  />
                  <span className="font-medium text-sm text-foreground flex-1">{kat.name}</span>
                  <Badge
                    variant="secondary"
                    className="font-normal text-[10px] uppercase tracking-wider flex items-center px-1.5 py-0 shrink-0"
                  >
                    {getTypIcon(kat.typ)}
                    {getTypLabel(kat.typ)}
                  </Badge>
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
                        <AlertDialogTitle>Kategorie löschen?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Sind Sie sicher, dass Sie die Kategorie „{kat.name}" löschen möchten? Diese Aktion kann nicht rückgängig gemacht werden.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Abbrechen</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(kat.id)}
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
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Tags className="h-12 w-12 text-muted-foreground/30 mb-4" />
              <h3 className="text-lg font-medium text-foreground">Keine Kategorien vorhanden</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Erstellen Sie Ihre erste Kategorie über das Formular oben.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
