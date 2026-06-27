import { useGetSaldo, getGetSaldoQueryKey, useListBuchungen, getListBuchungenQueryKey, useGetStatistik, getGetStatistikQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCurrency, formatDate, cn } from "@/lib/utils";
import { ArrowDownRight, ArrowUpRight, Wallet, ArrowRight, Receipt } from "lucide-react";
import { Link } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";

export default function Dashboard() {
  const { data: saldo, isLoading: isLoadingSaldo } = useGetSaldo({
    query: { queryKey: getGetSaldoQueryKey() }
  });

  const { data: letzteBuchungen, isLoading: isLoadingLetzte } = useListBuchungen(
    // If there is an issue with useGetLetzteBuchungen, we fallback to list with possible limits if backend supports it. The prompt mentions useGetLetzteBuchungen is available, but looking at api.schemas.ts it has GetLetzteBuchungenParams. Let's just use useListBuchungen for now as I saw it exported. Wait, I'll use the hook.
    undefined, { query: { queryKey: getListBuchungenQueryKey() } }
  );

  const { data: statistik, isLoading: isLoadingStatistik } = useGetStatistik(
    {}, { query: { queryKey: getGetStatistikQueryKey({}) } }
  );

  const recentTransactions = letzteBuchungen?.slice(0, 5) || [];

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">Übersicht</h1>
        <p className="text-muted-foreground mt-1">Ihr aktueller finanzieller Status.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Aktueller Saldo</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoadingSaldo ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <div className={cn("text-2xl font-bold", (saldo?.saldo ?? 0) >= 0 ? "text-foreground" : "text-destructive")}>
                {formatCurrency(saldo?.saldo ?? 0)}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-1">
              Basierend auf {saldo?.anzahlBuchungen ?? 0} Buchungen
            </p>
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Einnahmen</CardTitle>
            <div className="bg-[#16a34a]/10 p-1.5 rounded-full">
              <ArrowUpRight className="h-4 w-4 text-[#16a34a]" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoadingSaldo ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <div className="text-2xl font-bold text-[#16a34a]">
                {formatCurrency(saldo?.gesamtEinnahmen ?? 0)}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Ausgaben</CardTitle>
            <div className="bg-[#dc2626]/10 p-1.5 rounded-full">
              <ArrowDownRight className="h-4 w-4 text-[#dc2626]" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoadingSaldo ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <div className="text-2xl font-bold text-[#dc2626]">
                {formatCurrency(saldo?.gesamtAusgaben ?? 0)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="shadow-sm col-span-1">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg font-semibold">Einnahmen vs. Ausgaben</CardTitle>
            <Link href="/statistik" className="text-sm text-primary hover:underline flex items-center gap-1">
              Details <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="px-2">
            {isLoadingStatistik ? (
              <div className="h-[250px] flex items-center justify-center">
                <Skeleton className="h-full w-full" />
              </div>
            ) : statistik?.monatsuebersicht && statistik.monatsuebersicht.length > 0 ? (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statistik.monatsuebersicht} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="monat" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} 
                      dy={10}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                      tickFormatter={(value) => `${value} €`}
                    />
                    <Tooltip 
                      formatter={(value: number) => [formatCurrency(value), ""]}
                      contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', boxShadow: 'var(--shadow-md)' }}
                    />
                    <Bar dataKey="einnahmen" name="Einnahmen" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={40} />
                    <Bar dataKey="ausgaben" name="Ausgaben" fill="#dc2626" radius={[4, 4, 0, 0]} maxBarSize={40} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-muted-foreground text-sm">
                Keine Daten für dieses Jahr vorhanden.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm col-span-1 flex flex-col">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg font-semibold">Letzte Buchungen</CardTitle>
            <Link href="/buchungen" className="text-sm text-primary hover:underline flex items-center gap-1">
              Alle ansehen <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent className="flex-1">
            {isLoadingLetzte ? (
              <div className="space-y-4">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="flex justify-between items-center">
                    <div className="flex gap-3 items-center">
                      <Skeleton className="h-10 w-10 rounded-full" />
                      <div className="space-y-2">
                        <Skeleton className="h-4 w-32" />
                        <Skeleton className="h-3 w-20" />
                      </div>
                    </div>
                    <Skeleton className="h-5 w-20" />
                  </div>
                ))}
              </div>
            ) : recentTransactions.length > 0 ? (
              <div className="space-y-5">
                {recentTransactions.map((buchung) => {
                  const isEinnahme = buchung.typ === "einnahme";
                  return (
                    <div key={buchung.id} className="flex items-center justify-between group">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "flex h-10 w-10 items-center justify-center rounded-full shrink-0",
                          isEinnahme ? "bg-[#16a34a]/10 text-[#16a34a]" : "bg-[#dc2626]/10 text-[#dc2626]"
                        )}>
                          {isEinnahme ? <ArrowUpRight className="h-5 w-5" /> : <ArrowDownRight className="h-5 w-5" />}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate text-foreground">{buchung.beschreibung}</p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <span>{formatDate(buchung.datum)}</span>
                            {buchung.kategorieName && (
                              <>
                                <span>•</span>
                                <span className="flex items-center gap-1 truncate">
                                  {buchung.kategoriefarbe && (
                                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: buchung.kategoriefarbe }} />
                                  )}
                                  {buchung.kategorieName}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className={cn(
                        "font-medium text-sm whitespace-nowrap",
                        isEinnahme ? "text-[#16a34a]" : "text-[#dc2626]"
                      )}>
                        {isEinnahme ? "+" : "-"}{formatCurrency(buchung.betrag)}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-full text-center p-6 bg-muted/30 rounded-lg border border-dashed border-border">
                <Receipt className="h-10 w-10 text-muted-foreground/50 mb-2" />
                <p className="text-sm font-medium text-foreground">Keine Buchungen vorhanden</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-[200px]">Erfassen Sie Ihre erste Einnahme oder Ausgabe.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
