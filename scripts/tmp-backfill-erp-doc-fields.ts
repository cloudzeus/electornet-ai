import { db } from "../lib/db";
import { s1 } from "../lib/softone";
import { ORDER_OBJECT } from "../lib/softone/order-doc-core";

// ξαναδιαβάζει SALDOC.SERIES/FPRMS/CMPFINCODE (μόνο ανάγνωση στο SoftOne) για ήδη σταλμένες παραγγελίες που δεν τα έχουν ακόμη
const bare = (v: unknown): string | null => { const s = typeof v === "string" ? v : v != null ? String(v) : ""; if (!s) return null; return /^-?\d+\|/.test(s) ? s.split("|")[0] : s; };

async function main() {
  const rows = await db.erpSync.findMany({
    where: { status: "sent", erpDocId: { not: null }, OR: [{ docSeries: null }, { docFprms: null }, { docFincode: null }] },
    select: { orderId: true, erpDocId: true, docNo: true },
  });
  console.log(`${rows.length} παραστατικά προς συμπλήρωση`);
  let ok = 0, fail = 0;
  for (const r of rows) {
    const back = await s1("getData", { object: ORDER_OBJECT, key: r.erpDocId, locateinfo: "SALDOC:SERIES,FPRMS,CMPFINCODE" }).catch((e: Error) => ({ success: false, error: e.message }));
    const h = (back?.data?.SALDOC?.[0] ?? {}) as Record<string, unknown>;
    if (!back?.success) { fail++; console.log(`✗ ${r.docNo ?? r.erpDocId}: ${back?.error ?? "άγνωστο σφάλμα"}`); continue; }
    const docSeries = bare(h.SERIES), docFprms = bare(h.FPRMS), docFincode = bare(h.CMPFINCODE);
    await db.erpSync.update({ where: { orderId: r.orderId }, data: { docSeries, docFprms, docFincode } });
    ok++;
    console.log(`✓ ${r.docNo ?? r.erpDocId}: σειρά ${docSeries ?? "—"} · τύπος ${docFprms ?? "—"} · παραστατικό ${docFincode ?? "—"}`);
  }
  console.log(`\n${ok} ενημερώθηκαν, ${fail} απέτυχαν`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
