import { useMemo, useState } from "react";
import { useListBuchungen, getListBuchungenQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatCurrency } from "@/lib/utils";
import { Printer, Download, FileText, TrendingUp, TrendingDown, Scale } from "lucide-react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

// ---------- helpers ----------
const fmt = (n: number) =>
  n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
const sign = (n: number) => (n >= 0 ? "+" : "") + fmt(n);

function startOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
function today() {
  return new Date().toISOString().slice(0, 10);
}
function startOfQuarter() {
  const d = new Date();
  const q = Math.floor(d.getMonth() / 3);
  return `${d.getFullYear()}-${String(q * 3 + 1).padStart(2, "0")}-01`;
}
function startOfYear() {
  return `${new Date().getFullYear()}-01-01`;
}

// ---------- report computation ----------
type Buchung = {
  datum: string;
  typ: string;
  betrag: number;
  kategorieName?: string | null;
  buchungskontoNummer?: string | null;
  buchungskontoBezeichnung?: string | null;
};

function computeReport(rows: Buchung[]) {
  const einnahmen = rows.filter((r) => r.typ === "einnahme").reduce((s, r) => s + r.betrag, 0);
  const ausgaben = rows.filter((r) => r.typ === "ausgabe").reduce((s, r) => s + r.betrag, 0);

  // monthly breakdown
  const monatsMap = new Map<string, { einnahmen: number; ausgaben: number; anzahl: number }>();
  for (const r of rows) {
    const monat = r.datum.slice(0, 7);
    if (!monatsMap.has(monat)) monatsMap.set(monat, { einnahmen: 0, ausgaben: 0, anzahl: 0 });
    const m = monatsMap.get(monat)!;
    m.anzahl++;
    if (r.typ === "einnahme") m.einnahmen += r.betrag;
    else m.ausgaben += r.betrag;
  }
  const monatsUebersicht = [...monatsMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monat, v]) => ({ monat, ...v, saldo: v.einnahmen - v.ausgaben }));

  // category breakdown
  const katMap = new Map<string, { einnahmen: number; ausgaben: number; anzahl: number }>();
  for (const r of rows) {
    const key = r.kategorieName ?? "Ohne Kategorie";
    if (!katMap.has(key)) katMap.set(key, { einnahmen: 0, ausgaben: 0, anzahl: 0 });
    const k = katMap.get(key)!;
    k.anzahl++;
    if (r.typ === "einnahme") k.einnahmen += r.betrag;
    else k.ausgaben += r.betrag;
  }
  const kategorien = [...katMap.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.einnahmen + b.ausgaben - (a.einnahmen + a.ausgaben));

  // buchungskonto breakdown
  const kontoMap = new Map<string, { einnahmen: number; ausgaben: number; anzahl: number }>();
  for (const r of rows) {
    const num = r.buchungskontoNummer;
    const bez = r.buchungskontoBezeichnung;
    const key = num ? `${num}${bez ? " – " + bez : ""}` : "Ohne Buchungskonto";
    if (!kontoMap.has(key)) kontoMap.set(key, { einnahmen: 0, ausgaben: 0, anzahl: 0 });
    const k = kontoMap.get(key)!;
    k.anzahl++;
    if (r.typ === "einnahme") k.einnahmen += r.betrag;
    else k.ausgaben += r.betrag;
  }
  const konten = [...kontoMap.entries()]
    .map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => b.ausgaben - a.ausgaben);

  return { einnahmen, ausgaben, saldo: einnahmen - ausgaben, monatsUebersicht, kategorien, konten };
}

// ---------- export ----------
function buildPrintHtml(
  report: ReturnType<typeof computeReport>,
  von: string,
  bis: string
) {
  const zeitraum = von && bis ? `${von} bis ${bis}` : von ? `ab ${von}` : bis ? `bis ${bis}` : "Gesamter Zeitraum";
  const tableHtml = (headers: string[], rows: (string | number)[][]) =>
    `<table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>
     ${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}
     </tbody></table>`;

  return `<!DOCTYPE html><html lang="de"><head><meta charset="UTF-8"><title>Kassenbuch – Auswertung</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;font-size:11px;color:#111;padding:20px}
    h1{font-size:16px;margin-bottom:4px}h2{font-size:12px;margin:16px 0 6px;color:#444}
    .meta{font-size:10px;color:#666;margin-bottom:12px}
    .summary{display:flex;gap:16px;margin-bottom:16px}
    .card{flex:1;border:1px solid #ddd;border-radius:4px;padding:8px}
    .card label{font-size:9px;color:#666;display:block}
    .card .val{font-size:14px;font-weight:bold}
    .green{color:#16a34a}.red{color:#dc2626}
    table{width:100%;border-collapse:collapse;margin-bottom:16px}
    th{background:#16a34a;color:#fff;text-align:left;padding:4px 6px;font-size:10px}
    td{padding:3px 6px;border-bottom:1px solid #e5e7eb;font-size:10px}
    tr:nth-child(even) td{background:#f9fafb}
    td:nth-child(n+2){text-align:right}th:nth-child(n+2){text-align:right}
    @media print{body{padding:0}}
  </style></head><body>
  <h1>Kassenbuch – Auswertung</h1>
  <p class="meta">Zeitraum: ${zeitraum} &nbsp;|&nbsp; Exportiert am ${new Date().toLocaleDateString("de-DE")}</p>
  <div class="summary">
    <div class="card"><label>Einnahmen</label><span class="val green">${fmt(report.einnahmen)}</span></div>
    <div class="card"><label>Ausgaben</label><span class="val red">${fmt(report.ausgaben)}</span></div>
    <div class="card"><label>Saldo</label><span class="val">${fmt(report.saldo)}</span></div>
  </div>
  <h2>Monatliche Übersicht</h2>
  ${tableHtml(
    ["Monat", "Einnahmen", "Ausgaben", "Saldo", "Buchungen"],
    report.monatsUebersicht.map((r) => [r.monat, fmt(r.einnahmen), fmt(r.ausgaben), fmt(r.saldo), r.anzahl])
  )}
  <h2>Nach Kategorie</h2>
  ${tableHtml(
    ["Kategorie", "Einnahmen", "Ausgaben", "Buchungen"],
    report.kategorien.map((r) => [r.name, fmt(r.einnahmen), fmt(r.ausgaben), r.anzahl])
  )}
  ${report.konten.some((k) => k.name !== "Ohne Buchungskonto") ? `<h2>Nach Buchungskonto</h2>
  ${tableHtml(
    ["Buchungskonto", "Einnahmen", "Ausgaben", "Buchungen"],
    report.konten.map((r) => [r.name, fmt(r.einnahmen), fmt(r.ausgaben), r.anzahl])
  )}` : ""}
  </body></html>`;
}

function doExportPdf(report: ReturnType<typeof computeReport>, von: string, bis: string) {
  const zeitraum = von && bis ? `${von} bis ${bis}` : von ? `ab ${von}` : bis ? `bis ${bis}` : "Gesamt";
  const doc = new jsPDF({ orientation: "landscape" });
  const green: [number, number, number] = [22, 163, 74];
  const altRow: [number, number, number] = [248, 248, 246];

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("Kassenbuch – Auswertung", 14, 14);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(120);
  doc.text(`Zeitraum: ${zeitraum}  |  Exportiert am ${new Date().toLocaleDateString("de-DE")}`, 14, 20);
  doc.setTextColor(0);

  // summary row
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(22, 163, 74);
  doc.text(`Einnahmen: ${fmt(report.einnahmen)}`, 14, 28);
  doc.setTextColor(220, 38, 38);
  doc.text(`Ausgaben: ${fmt(report.ausgaben)}`, 110, 28);
  doc.setTextColor(0);
  doc.text(`Saldo: ${fmt(report.saldo)}`, 200, 28);
  doc.setFont("helvetica", "normal");

  let y = 34;

  autoTable(doc, {
    startY: y,
    head: [["Monat", "Einnahmen", "Ausgaben", "Saldo", "Buchungen"]],
    body: report.monatsUebersicht.map((r) => [
      r.monat,
      fmt(r.einnahmen),
      fmt(r.ausgaben),
      fmt(r.saldo),
      r.anzahl,
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: green, textColor: 255 },
    alternateRowStyles: { fillColor: altRow },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" }, 4: { halign: "right" } },
    didParseCell(data) {
      if (data.section === "body" && data.column.index === 3) {
        const v = parseFloat(String(data.cell.raw).replace(/[^0-9,-]/g, "").replace(",", "."));
        data.cell.styles.textColor = v >= 0 ? [22, 163, 74] : [220, 38, 38];
      }
    },
  });

  y = (doc as any).lastAutoTable.finalY + 8;

  autoTable(doc, {
    startY: y,
    head: [["Kategorie", "Einnahmen", "Ausgaben", "Buchungen"]],
    body: report.kategorien.map((r) => [r.name, fmt(r.einnahmen), fmt(r.ausgaben), r.anzahl]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: green, textColor: 255 },
    alternateRowStyles: { fillColor: altRow },
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
  });

  if (report.konten.some((k) => k.name !== "Ohne Buchungskonto")) {
    y = (doc as any).lastAutoTable.finalY + 8;
    autoTable(doc, {
      startY: y,
      head: [["Buchungskonto", "Einnahmen", "Ausgaben", "Buchungen"]],
      body: report.konten.map((r) => [r.name, fmt(r.einnahmen), fmt(r.ausgaben), r.anzahl]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: green, textColor: 255 },
      alternateRowStyles: { fillColor: altRow },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" }, 3: { halign: "right" } },
    });
  }

  doc.save(`Kassenbuch_Auswertung_${zeitraum.replace(/\s/g, "_")}.pdf`);
}

function doExportCsv(report: ReturnType<typeof computeReport>, von: string, bis: string) {
  const zeitraum = von && bis ? `${von} bis ${bis}` : "Gesamt";
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines: string[] = [
    `"Kassenbuch – Auswertung";"${zeitraum}"`,
    "",
    `"Einnahmen";"${fmt(report.einnahmen)}"`,
    `"Ausgaben";"${fmt(report.ausgaben)}"`,
    `"Saldo";"${fmt(report.saldo)}"`,
    "",
    "Monatliche Übersicht",
    ["Monat", "Einnahmen", "Ausgaben", "Saldo", "Buchungen"].map(esc).join(";"),
    ...report.monatsUebersicht.map((r) =>
      [r.monat, fmt(r.einnahmen), fmt(r.ausgaben), fmt(r.saldo), r.anzahl].map(esc).join(";")
    ),
    "",
    "Nach Kategorie",
    ["Kategorie", "Einnahmen", "Ausgaben", "Buchungen"].map(esc).join(";"),
    ...report.kategorien.map((r) =>
      [r.name, fmt(r.einnahmen), fmt(r.ausgaben), r.anzahl].map(esc).join(";")
    ),
    "",
    "Nach Buchungskonto",
    ["Buchungskonto", "Einnahmen", "Ausgaben", "Buchungen"].map(esc).join(";"),
    ...report.konten.map((r) =>
      [r.name, fmt(r.einnahmen), fmt(r.ausgaben), r.anzahl].map(esc).join(";")
    ),
  ];
  const bom = "\uFEFF";
  const blob = new Blob([bom + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Kassenbuch_Auswertung_${zeitraum.replace(/\s/g, "_")}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ---------- component ----------
export default function Auswertung() {
  const [von, setVon] = useState(startOfYear());
  const [bis, setBis] = useState(today());

  const params = {
    ...(von ? { von } : {}),
    ...(bis ? { bis } : {}),
  };

  const { data: rawBuchungen, isLoading } = useListBuchungen(
    // @ts-ignore
    params,
    // @ts-ignore
    { query: { queryKey: getListBuchungenQueryKey(params) } }
  );

  const buchungen: Buchung[] = (rawBuchungen ?? []).map((b) => ({
    datum: b.datum,
    typ: b.typ,
    betrag: b.betrag,
    kategorieName: b.kategorieName,
    buchungskontoNummer: b.buchungskontoNummer,
    buchungskontoBezeichnung: b.buchungskontoBezeichnung,
  }));

  const report = useMemo(() => computeReport(buchungen), [buchungen]);

  const applyPreset = (v: string, b: string) => { setVon(v); setBis(b); };

  const handlePrint = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(buildPrintHtml(report, von, bis));
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
  };

  const TableSkeleton = () => (
    <div className="space-y-2 p-4">
      {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-8 w-full" />)}
    </div>
  );

  return (
    <div className="space-y-6 pb-20 md:pb-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Auswertung</h1>
          <p className="text-muted-foreground mt-1">Detaillierte Auswertung nach Zeitraum, Kategorie und Buchungskonto.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={isLoading}>
            <Printer className="mr-2 h-4 w-4" />Drucken
          </Button>
          <Button variant="outline" size="sm" onClick={() => doExportCsv(report, von, bis)} disabled={isLoading}>
            <Download className="mr-2 h-4 w-4" />CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => doExportPdf(report, von, bis)} disabled={isLoading}>
            <FileText className="mr-2 h-4 w-4" />PDF
          </Button>
        </div>
      </div>

      {/* Filter */}
      <Card className="shadow-sm border-border">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-4 items-end">
            <div className="flex gap-3 items-end flex-wrap">
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Von</label>
                <Input type="date" value={von} onChange={(e) => setVon(e.target.value)} className="w-36" />
              </div>
              <div>
                <label className="text-xs text-muted-foreground mb-1 block">Bis</label>
                <Input type="date" value={bis} onChange={(e) => setBis(e.target.value)} className="w-36" />
              </div>
            </div>
            <div className="flex gap-2 flex-wrap">
              <Button variant="outline" size="sm" onClick={() => applyPreset(startOfMonth(), today())}>Akt. Monat</Button>
              <Button variant="outline" size="sm" onClick={() => applyPreset(startOfQuarter(), today())}>Akt. Quartal</Button>
              <Button variant="outline" size="sm" onClick={() => applyPreset(startOfYear(), today())}>Akt. Jahr</Button>
              <Button variant="outline" size="sm" onClick={() => { setVon(""); setBis(""); }}>Gesamt</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="shadow-sm border-border">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Einnahmen</span>
              <TrendingUp className="h-4 w-4 text-[#16a34a]" />
            </div>
            {isLoading ? <Skeleton className="h-8 w-32" /> : (
              <p className="text-2xl font-bold text-[#16a34a]">{formatCurrency(report.einnahmen)}</p>
            )}
          </CardContent>
        </Card>
        <Card className="shadow-sm border-border">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Ausgaben</span>
              <TrendingDown className="h-4 w-4 text-[#dc2626]" />
            </div>
            {isLoading ? <Skeleton className="h-8 w-32" /> : (
              <p className="text-2xl font-bold text-[#dc2626]">{formatCurrency(report.ausgaben)}</p>
            )}
          </CardContent>
        </Card>
        <Card className="shadow-sm border-border">
          <CardContent className="p-5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm text-muted-foreground">Saldo</span>
              <Scale className="h-4 w-4 text-muted-foreground" />
            </div>
            {isLoading ? <Skeleton className="h-8 w-32" /> : (
              <p className={cn("text-2xl font-bold", report.saldo >= 0 ? "text-[#16a34a]" : "text-[#dc2626]")}>
                {sign(report.saldo)}
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Monthly table */}
      <Card className="shadow-sm border-border">
        <CardHeader className="pb-0 pt-4 px-4">
          <CardTitle className="text-base">Monatliche Übersicht</CardTitle>
        </CardHeader>
        {isLoading ? <TableSkeleton /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {["Monat", "Einnahmen", "Ausgaben", "Saldo", "Buchungen"].map((h) => (
                    <th key={h} className="text-left px-4 py-2 text-xs font-semibold text-muted-foreground first:text-left [&:not(:first-child)]:text-right">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {report.monatsUebersicht.length === 0 ? (
                  <tr><td colSpan={5} className="text-center text-muted-foreground py-8 text-sm">Keine Daten im gewählten Zeitraum</td></tr>
                ) : report.monatsUebersicht.map((r) => (
                  <tr key={r.monat} className="hover:bg-muted/20 transition-colors">
                    <td className="px-4 py-2 font-mono text-sm">{r.monat}</td>
                    <td className="px-4 py-2 text-right text-[#16a34a] font-medium">{formatCurrency(r.einnahmen)}</td>
                    <td className="px-4 py-2 text-right text-[#dc2626] font-medium">{formatCurrency(r.ausgaben)}</td>
                    <td className={cn("px-4 py-2 text-right font-semibold", r.saldo >= 0 ? "text-[#16a34a]" : "text-[#dc2626]")}>
                      {sign(r.saldo)}
                    </td>
                    <td className="px-4 py-2 text-right text-muted-foreground">{r.anzahl}</td>
                  </tr>
                ))}
              </tbody>
              {report.monatsUebersicht.length > 0 && (
                <tfoot className="border-t-2 border-border bg-muted/30">
                  <tr>
                    <td className="px-4 py-2 font-bold text-sm">Gesamt</td>
                    <td className="px-4 py-2 text-right font-bold text-[#16a34a]">{formatCurrency(report.einnahmen)}</td>
                    <td className="px-4 py-2 text-right font-bold text-[#dc2626]">{formatCurrency(report.ausgaben)}</td>
                    <td className={cn("px-4 py-2 text-right font-bold", report.saldo >= 0 ? "text-[#16a34a]" : "text-[#dc2626]")}>{sign(report.saldo)}</td>
                    <td className="px-4 py-2 text-right font-bold text-muted-foreground">{report.monatsUebersicht.reduce((s, r) => s + r.anzahl, 0)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </Card>

      {/* Category + Konto side by side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="shadow-sm border-border">
          <CardHeader className="pb-0 pt-4 px-4">
            <CardTitle className="text-base">Nach Kategorie</CardTitle>
          </CardHeader>
          {isLoading ? <TableSkeleton /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    {["Kategorie", "Einnahmen", "Ausgaben", "Anz."].map((h, i) => (
                      <th key={h} className={cn("px-4 py-2 text-xs font-semibold text-muted-foreground", i === 0 ? "text-left" : "text-right")}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.kategorien.length === 0 ? (
                    <tr><td colSpan={4} className="text-center text-muted-foreground py-8 text-sm">Keine Daten</td></tr>
                  ) : report.kategorien.map((r) => (
                    <tr key={r.name} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-2">{r.name}</td>
                      <td className="px-4 py-2 text-right text-[#16a34a]">{r.einnahmen > 0 ? formatCurrency(r.einnahmen) : "–"}</td>
                      <td className="px-4 py-2 text-right text-[#dc2626]">{r.ausgaben > 0 ? formatCurrency(r.ausgaben) : "–"}</td>
                      <td className="px-4 py-2 text-right text-muted-foreground">{r.anzahl}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="shadow-sm border-border">
          <CardHeader className="pb-0 pt-4 px-4">
            <CardTitle className="text-base">Nach Buchungskonto</CardTitle>
          </CardHeader>
          {isLoading ? <TableSkeleton /> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    {["Buchungskonto", "Einnahmen", "Ausgaben", "Anz."].map((h, i) => (
                      <th key={h} className={cn("px-4 py-2 text-xs font-semibold text-muted-foreground", i === 0 ? "text-left" : "text-right")}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {report.konten.length === 0 ? (
                    <tr><td colSpan={4} className="text-center text-muted-foreground py-8 text-sm">Keine Daten</td></tr>
                  ) : report.konten.map((r) => (
                    <tr key={r.name} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-2 font-mono text-xs">{r.name}</td>
                      <td className="px-4 py-2 text-right text-[#16a34a]">{r.einnahmen > 0 ? formatCurrency(r.einnahmen) : "–"}</td>
                      <td className="px-4 py-2 text-right text-[#dc2626]">{r.ausgaben > 0 ? formatCurrency(r.ausgaben) : "–"}</td>
                      <td className="px-4 py-2 text-right text-muted-foreground">{r.anzahl}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
