import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export type ExportRow = {
  datum: string;
  beschreibung: string;
  typ: string;
  betrag: number;
  kategorieName?: string | null;
  buchungskontoNummer?: string | null;
  buchungskontoBezeichnung?: string | null;
  notiz?: string | null;
};

const formatEuro = (n: number) =>
  n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

const headers = ["Datum", "Beschreibung", "Typ", "Betrag", "Kategorie", "Buchungskonto", "Notiz"];

const toRow = (b: ExportRow) => [
  b.datum,
  b.beschreibung,
  b.typ === "einnahme" ? "Einnahme" : "Ausgabe",
  (b.typ === "einnahme" ? "+" : "-") + formatEuro(b.betrag),
  b.kategorieName ?? "",
  b.buchungskontoNummer
    ? `${b.buchungskontoNummer}${b.buchungskontoBezeichnung ? " – " + b.buchungskontoBezeichnung : ""}`
    : "",
  b.notiz ?? "",
];

export function exportCsv(rows: ExportRow[], filename = "buchungen.csv") {
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escape).join(";"),
    ...rows.map((b) => toRow(b).map(escape).join(";")),
  ];
  const bom = "\uFEFF";
  const blob = new Blob([bom + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportPdf(rows: ExportRow[], title = "Kassenbuch – Buchungen") {
  const doc = new jsPDF({ orientation: "landscape" });

  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text(title, 14, 16);

  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(120);
  doc.text(`Exportiert am ${new Date().toLocaleDateString("de-DE")} – ${rows.length} Buchungen`, 14, 22);
  doc.setTextColor(0);

  const einnahmen = rows.filter((r) => r.typ === "einnahme").reduce((s, r) => s + r.betrag, 0);
  const ausgaben = rows.filter((r) => r.typ === "ausgabe").reduce((s, r) => s + r.betrag, 0);

  autoTable(doc, {
    startY: 28,
    head: [headers],
    body: rows.map(toRow),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [248, 248, 246] },
    columnStyles: {
      0: { cellWidth: 22 },
      3: { halign: "right", cellWidth: 28 },
    },
    didParseCell(data) {
      if (data.section === "body" && data.column.index === 2) {
        data.cell.styles.textColor =
          data.cell.raw === "Einnahme" ? [22, 163, 74] : [220, 38, 38];
      }
    },
    foot: [
      [
        "",
        "",
        "Einnahmen",
        "+" + formatEuro(einnahmen),
        "",
        "",
        "",
      ],
      [
        "",
        "",
        "Ausgaben",
        "-" + formatEuro(ausgaben),
        "",
        "",
        "",
      ],
      [
        "",
        "",
        "Saldo",
        formatEuro(einnahmen - ausgaben),
        "",
        "",
        "",
      ],
    ],
    footStyles: { fontStyle: "bold", fillColor: [240, 240, 238] },
  });

  doc.save(title.replace(/\s+/g, "_") + ".pdf");
}

export function printBuchungen(rows: ExportRow[], title = "Kassenbuch – Buchungen") {
  const formatEuroLocal = (n: number) =>
    n.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

  const einnahmen = rows.filter((r) => r.typ === "einnahme").reduce((s, r) => s + r.betrag, 0);
  const ausgaben = rows.filter((r) => r.typ === "ausgabe").reduce((s, r) => s + r.betrag, 0);
  const saldo = einnahmen - ausgaben;

  const rowsHtml = rows
    .map((b) => {
      const konto = b.buchungskontoNummer
        ? `${b.buchungskontoNummer}${b.buchungskontoBezeichnung ? " – " + b.buchungskontoBezeichnung : ""}`
        : "";
      const color = b.typ === "einnahme" ? "#16a34a" : "#dc2626";
      const sign = b.typ === "einnahme" ? "+" : "-";
      return `<tr>
        <td>${b.datum}</td>
        <td>${b.beschreibung}</td>
        <td style="color:${color}">${b.typ === "einnahme" ? "Einnahme" : "Ausgabe"}</td>
        <td style="text-align:right;color:${color}">${sign}${formatEuroLocal(b.betrag)}</td>
        <td>${b.kategorieName ?? ""}</td>
        <td>${konto}</td>
        <td>${b.notiz ?? ""}</td>
      </tr>`;
    })
    .join("");

  const html = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<title>${title}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, sans-serif; font-size: 11px; color: #111; padding: 20px; }
  h1 { font-size: 16px; margin-bottom: 4px; }
  .meta { font-size: 10px; color: #666; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #16a34a; color: #fff; text-align: left; padding: 5px 6px; font-size: 10px; }
  td { padding: 4px 6px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
  tr:nth-child(even) td { background: #f9fafb; }
  tfoot td { font-weight: bold; border-top: 2px solid #111; background: #f3f4f6; }
  td:nth-child(4) { text-align: right; white-space: nowrap; }
  tfoot td:nth-child(4) { text-align: right; }
  @media print { body { padding: 0; } }
</style>
</head>
<body>
<h1>${title}</h1>
<p class="meta">Exportiert am ${new Date().toLocaleDateString("de-DE")} &nbsp;|&nbsp; ${rows.length} Buchungen</p>
<table>
  <thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
  <tbody>${rowsHtml}</tbody>
  <tfoot>
    <tr><td colspan="3">Einnahmen</td><td>+${formatEuroLocal(einnahmen)}</td><td colspan="3"></td></tr>
    <tr><td colspan="3">Ausgaben</td><td>-${formatEuroLocal(ausgaben)}</td><td colspan="3"></td></tr>
    <tr><td colspan="3">Saldo</td><td>${formatEuroLocal(saldo)}</td><td colspan="3"></td></tr>
  </tfoot>
</table>
</body>
</html>`;

  const w = window.open("", "_blank");
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => { w.print(); }, 300);
}
