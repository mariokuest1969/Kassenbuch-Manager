import { useState } from "react";
import { 
  useGetStatistik, getGetStatistikQueryKey 
} from "@workspace/api-client-react";
import { 
  Card, CardContent, CardHeader, CardTitle, CardDescription 
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue 
} from "@/components/ui/select";
import { formatCurrency, cn } from "@/lib/utils";
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from "recharts";
import { BarChart3, TrendingUp, TrendingDown, Wallet } from "lucide-react";

export default function Statistik() {
  const currentYear = new Date().getFullYear();
  const [selectedJahr, setSelectedJahr] = useState<string>(currentYear.toString());

  const { data: statistik, isLoading } = useGetStatistik(
    { jahr: parseInt(selectedJahr) }, 
    { query: { queryKey: getGetStatistikQueryKey({ jahr: parseInt(selectedJahr) }) } }
  );

  const jahre = Array.from({ length: 5 }, (_, i) => (currentYear - i).toString());

  const hasMonatsDaten = statistik?.monatsuebersicht && statistik.monatsuebersicht.length > 0;
  
  const topAusgaben = statistik?.topKategorien?.filter(k => k.betrag > 0 && k.anzahl > 0 && k.farbe !== undefined) || [];

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Statistik</h1>
          <p className="text-muted-foreground mt-1">Auswertungen und Analysen Ihrer Finanzen.</p>
        </div>
        <div className="w-full sm:w-48">
          <Select value={selectedJahr} onValueChange={setSelectedJahr}>
            <SelectTrigger>
              <SelectValue placeholder="Jahr auswählen" />
            </SelectTrigger>
            <SelectContent>
              {jahre.map(jahr => (
                <SelectItem key={jahr} value={jahr}>{jahr}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Jahresüberschuss</CardTitle>
            <Wallet className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <div className={cn("text-2xl font-bold", (statistik?.saldo ?? 0) >= 0 ? "text-foreground" : "text-destructive")}>
                {formatCurrency(statistik?.saldo ?? 0)}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Einnahmen ({selectedJahr})</CardTitle>
            <div className="bg-[#16a34a]/10 p-1.5 rounded-full">
              <TrendingUp className="h-4 w-4 text-[#16a34a]" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <div className="text-2xl font-bold text-[#16a34a]">
                {formatCurrency(statistik?.einnahmen ?? 0)}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Ausgaben ({selectedJahr})</CardTitle>
            <div className="bg-[#dc2626]/10 p-1.5 rounded-full">
              <TrendingDown className="h-4 w-4 text-[#dc2626]" />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              <div className="text-2xl font-bold text-[#dc2626]">
                {formatCurrency(statistik?.ausgaben ?? 0)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle>Einnahmen vs. Ausgaben pro Monat</CardTitle>
          <CardDescription>Verlauf über das gesamte Jahr {selectedJahr}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="h-[350px] flex items-center justify-center">
              <Skeleton className="h-full w-full" />
            </div>
          ) : hasMonatsDaten ? (
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statistik?.monatsuebersicht} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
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
                  <RechartsTooltip 
                    formatter={(value: number) => [formatCurrency(value), ""]}
                    contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', boxShadow: 'var(--shadow-md)' }}
                  />
                  <Legend wrapperStyle={{ paddingTop: '20px' }} />
                  <Bar dataKey="einnahmen" name="Einnahmen" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={50} />
                  <Bar dataKey="ausgaben" name="Ausgaben" fill="#dc2626" radius={[4, 4, 0, 0]} maxBarSize={50} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[350px] flex flex-col items-center justify-center text-muted-foreground">
              <BarChart3 className="h-12 w-12 text-muted-foreground/30 mb-3" />
              <p>Keine Monatsdaten für das Jahr {selectedJahr} vorhanden.</p>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Top Kategorien</CardTitle>
            <CardDescription>Die größten Posten im Jahr {selectedJahr}</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-[300px] flex items-center justify-center">
                <Skeleton className="h-48 w-48 rounded-full" />
              </div>
            ) : topAusgaben.length > 0 ? (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={topAusgaben}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      paddingAngle={2}
                      dataKey="betrag"
                      nameKey="kategorieName"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      labelLine={false}
                    >
                      {topAusgaben.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.farbe || `hsl(var(--chart-${(index % 5) + 1}))`} />
                      ))}
                    </Pie>
                    <RechartsTooltip 
                      formatter={(value: number) => [formatCurrency(value), "Summe"]}
                      contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', boxShadow: 'var(--shadow-md)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
               <div className="h-[300px] flex items-center justify-center text-muted-foreground text-sm">
                Keine kategorisierten Daten vorhanden.
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle>Verteilung</CardTitle>
            <CardDescription>Zusammenfassung nach Kategorie</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-4 mt-2">
                {[...Array(5)].map((_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : topAusgaben.length > 0 ? (
              <div className="space-y-4">
                {topAusgaben.map((kat, index) => {
                  const percent = statistik?.ausgaben ? (kat.betrag / statistik.ausgaben) * 100 : 0;
                  return (
                    <div key={index} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div 
                          className="w-3 h-3 rounded-full shrink-0" 
                          style={{ backgroundColor: kat.farbe || `hsl(var(--chart-${(index % 5) + 1}))` }}
                        />
                        <div>
                          <p className="font-medium text-sm">{kat.kategorieName}</p>
                          <p className="text-xs text-muted-foreground">{kat.anzahl} Buchungen</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-sm text-foreground">{formatCurrency(kat.betrag)}</p>
                        <p className="text-xs text-muted-foreground">{percent.toFixed(1)}%</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
               <div className="h-[250px] flex items-center justify-center text-muted-foreground text-sm">
                Keine kategorisierten Daten vorhanden.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
