import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { 
  useListKategorien, getListKategorienQueryKey, 
  useCreateKategorie, useDeleteKategorie 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { 
  Card, CardContent, CardDescription, CardHeader, CardTitle 
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { 
  Form, FormControl, FormField, FormItem, FormLabel, FormMessage 
} from "@/components/ui/form";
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
import { cn } from "@/lib/utils";

const kategorieSchema = z.object({
  name: z.string().min(1, "Name ist erforderlich"),
  typ: z.enum(["einnahme", "ausgabe", "beide"]),
  farbe: z.string().regex(/^#[0-9A-Fa-f]{6}$/i, "Gültiger Hex-Farbcode erforderlich (z.B. #ff0000)"),
});

type KategorieFormValues = z.infer<typeof kategorieSchema>;

export default function Kategorien() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: kategorien, isLoading } = useListKategorien({
    query: { queryKey: getListKategorienQueryKey() }
  });

  const createKategorie = useCreateKategorie();
  const deleteKategorie = useDeleteKategorie();

  const form = useForm<KategorieFormValues>({
    resolver: zodResolver(kategorieSchema),
    defaultValues: {
      name: "",
      typ: "ausgabe",
      farbe: "#dc2626",
    },
  });

  const onSubmit = async (data: KategorieFormValues) => {
    setIsSubmitting(true);
    try {
      await createKategorie.mutateAsync({ data });
      toast({ title: "Kategorie erstellt", description: "Die Kategorie wurde erfolgreich angelegt." });
      form.reset({ name: "", typ: "ausgabe", farbe: "#dc2626" });
      queryClient.invalidateQueries({ queryKey: getListKategorienQueryKey() });
    } catch (error) {
      toast({ title: "Fehler", description: "Kategorie konnte nicht erstellt werden.", variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteKategorie.mutateAsync({ id });
      toast({ title: "Kategorie gelöscht", description: "Die Kategorie wurde erfolgreich entfernt." });
      queryClient.invalidateQueries({ queryKey: getListKategorienQueryKey() });
    } catch (error) {
      toast({ title: "Fehler", description: "Kategorie konnte nicht gelöscht werden. Möglicherweise wird sie noch verwendet.", variant: "destructive" });
    }
  };

  const getTypIcon = (typ: string) => {
    switch (typ) {
      case "einnahme": return <ArrowUpRight className="h-3 w-3 mr-1" />;
      case "ausgabe": return <ArrowDownRight className="h-3 w-3 mr-1" />;
      case "beide": return <ArrowRightLeft className="h-3 w-3 mr-1" />;
      default: return null;
    }
  };

  const getTypLabel = (typ: string) => {
    switch (typ) {
      case "einnahme": return "Einnahme";
      case "ausgabe": return "Ausgabe";
      case "beide": return "Beide";
      default: return typ;
    }
  };

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Kategorien</h1>
        <p className="text-muted-foreground mt-1">Verwalten Sie Ihre Kategorien für Einnahmen und Ausgaben.</p>
      </div>

      <div className="grid gap-6 md:grid-cols-3 items-start">
        <div className="md:col-span-1">
          <Card className="shadow-sm sticky top-6">
            <CardHeader>
              <CardTitle className="text-lg">Neue Kategorie</CardTitle>
              <CardDescription>Erstellen Sie eine neue Kategorie zur besseren Übersicht.</CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name</FormLabel>
                        <FormControl>
                          <Input placeholder="z.B. Büromaterial" {...field} />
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
                        <FormLabel>Typ</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Wählen Sie einen Typ" />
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
                        <FormLabel>Farbe (Hex-Code)</FormLabel>
                        <div className="flex gap-2">
                          <FormControl>
                            <Input type="color" className="w-12 h-10 p-1 cursor-pointer" {...field} />
                          </FormControl>
                          <FormControl>
                            <Input className="flex-1 uppercase font-mono" placeholder="#000000" {...field} />
                          </FormControl>
                        </div>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting ? "Wird gespeichert..." : (
                      <>
                        <Plus className="mr-2 h-4 w-4" />
                        Kategorie hinzufügen
                      </>
                    )}
                  </Button>
                </form>
              </Form>
            </CardContent>
          </Card>
        </div>

        <div className="md:col-span-2 space-y-4">
          {isLoading ? (
            <div className="space-y-3">
              {[...Array(4)].map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : kategorien && kategorien.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {kategorien.map((kat) => (
                <Card key={kat.id} className="shadow-sm hover:shadow-md transition-shadow">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div 
                        className="w-4 h-4 rounded-full border border-border/50 shrink-0" 
                        style={{ backgroundColor: kat.farbe }}
                      />
                      <div>
                        <p className="font-medium text-sm text-foreground">{kat.name}</p>
                        <Badge variant="secondary" className="mt-1 font-normal text-[10px] uppercase tracking-wider flex w-fit items-center px-1.5 py-0">
                          {getTypIcon(kat.typ)}
                          {getTypLabel(kat.typ)}
                        </Badge>
                      </div>
                    </div>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive shrink-0">
                          <Trash2 className="h-4 w-4" />
                          <span className="sr-only">Löschen</span>
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Kategorie löschen?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Sind Sie sicher, dass Sie die Kategorie "{kat.name}" löschen möchten? Diese Aktion kann nicht rückgängig gemacht werden.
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
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center bg-muted/30 rounded-lg border border-dashed border-border">
              <Tags className="h-12 w-12 text-muted-foreground/50 mb-3" />
              <h3 className="text-lg font-medium">Keine Kategorien</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm">
                Erstellen Sie Ihre ersten Kategorien, um Ihre Einnahmen und Ausgaben besser zu strukturieren.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
