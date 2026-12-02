import ExcelJS from "exceljs";
import { auth } from "@/lib/auth";
import { can } from "@/lib/rbac/permissions";
import { parsePeriod } from "@/lib/dashboard/period";
import { salesPack } from "@/lib/dashboard/analytics";

export const runtime = "nodejs";

/** Excel της ανάλυσης πωλήσεων για την περίοδο του dashboard (?p= ή ?from=&to=): ό,τι δείχνουν οι κάρτες. */
export async function GET(req: Request) {
  const session = await auth();
  const u = session?.user;
  if (!u || !(can(u.permissions, "orders.read") || can(u.permissions, "reports.read"))) return new Response("forbidden", { status: 403 });
  const q = new URL(req.url).searchParams;
  const p = parsePeriod({ p: q.get("p") ?? undefined, from: q.get("from") ?? undefined, to: q.get("to") ?? undefined });
  const store = u.storeId && !can(u.permissions, "orders.write") ? u.storeId : null;
  const d = await salesPack(p, store);

  const wb = new ExcelJS.Workbook();
  const sheet = (name: string, head: string[], rows: (string | number | null)[][]) => {
    const ws = wb.addWorksheet(name);
    ws.addRow(head).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
    ws.columns.forEach((c, i) => { c.width = i ? 16 : 40; });
  };
  const t = d["sx-trend"].trend;
  if (t) {
    const [rev, n] = t.metrics;
    sheet("Πορεία", ["Περίοδος", `Τζίρος ${p.label}`, `Τζίρος ${p.prevLabel}`, `Παραγγελίες ${p.label}`, `Παραγγελίες ${p.prevLabel}`],
      t.full.map((f, i) => [f, rev.lines[0].values[i], rev.lines[1].values[i], n.lines[0].values[i], n.lines[1].values[i]]));
  }
  sheet("Δείκτες", ["Δείκτης", "Τιμή", "Μεταβολή", "Σύγκριση"], (d["sx-kpis"].kpis ?? []).map((k) => [k.label, k.value, k.delta?.text ?? "", k.vs ?? ""]));
  for (const [id, name] of [["sx-categories", "Κατηγορίες"], ["sx-brands", "Μάρκες"], ["sx-regions", "Περιοχές"]] as const)
    sheet(name, ["Όνομα", "Τζίρος (€)", "Μερίδιο %", "Μεταβολή"], (d[id].rank ?? []).map((r) => [r.label, Math.round(r.value * 100) / 100, r.share != null ? Math.round(r.share * 10) / 10 : null, r.delta?.text ?? ""]));
  const prod = d["sx-products"].table;
  if (prod) sheet("Προϊόντα", ["Προϊόν", "Κατηγορία", ...prod.head.slice(1)], prod.rows.map((r) => [r.title, r.sub ?? "", ...r.cells]));
  sheet("Πληρωμή", ["Τρόπος", "Ολοκληρωμένες", "Μερίδιο %", "Σημείωση"], (d["sx-payment"].rank ?? []).map((r) => [r.label, r.value, r.share != null ? Math.round(r.share) : null, r.sub ?? ""]));
  sheet("Ακυρώσεις", ["Αιτία", "Πλήθος"], (d["sx-cancel"].rank ?? []).map((r) => [r.label, r.value]));

  const buf = await wb.xlsx.writeBuffer();
  return new Response(buf, { headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="poliseis-${p.fromYmd}-${p.toYmd}.xlsx"`, "cache-control": "no-store" } });
}
