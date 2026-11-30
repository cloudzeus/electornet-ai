import { db } from "../lib/db";
import { s1 } from "../lib/softone";
import { ORDER_OBJECT } from "../lib/softone/order-doc-core";

// ξαναδιαβάζει SALDOC.SERIES/FPRMS/CMPFINCODE (μόνο ανάγνωση στο SoftOne) για ήδη σταλμένες παραγγελίες.
// v2 (30/11/2026 17:05): SERIES/FPRMS γυρίζουν «κωδικός|περιγραφή» — κρατάμε την περιγραφή, πιο κατανοητή από τον κωδικό.
// Ξανατρέχει σε ΟΛΕΣ τις σταλμένες (όχι μόνο τις κενές) για να διορθώσει την πρώτη εκτέλεση, που κρατούσε τον γυμνό κωδικό.
const bare = (v: unknown): string | null => { const s = typeof v === "string" ? v : v != null ? String(v) : ""; return s || null; };
const named = (v: unknown): string | null => { const s = typeof v === "string" ? v : v != null ? String(v) : ""; if (!s) return null; const i = s.indexOf("|"); return i === -1 ? s : s.slice(i + 1) || s.slice(0, i); };

async function main() {
  const rows = await db.erpSync.findMany({
    where: { status: "sent", erpDocId: { not: null } },
    select: { orderId: true, erpDocId: true, docNo: true },
  });
  console.log(`${rows.length} παραστατικά προς συμπλήρωση`);
  let ok = 0, fail = 0;
  for (const r of rows) {
    const back = await s1("getData", { object: ORDER_OBJECT, key: r.erpDocId, locateinfo: "SALDOC:SERIES,FPRMS,CMPFINCODE" }).catch((e: Error) => ({ success: false, error: e.message }));
    const h = (back?.data?.SALDOC?.[0] ?? {}) as Record<string, unknown>;
    if (!back?.success) { fail++; console.log(`✗ ${r.docNo ?? r.erpDocId}: ${back?.error ?? "άγνωστο σφάλμα"}`); continue; }
    const docSeries = named(h.SERIES), docFprms = named(h.FPRMS), docFincode = bare(h.CMPFINCODE);
    await db.erpSync.update({ where: { orderId: r.orderId }, data: { docSeries, docFprms, docFincode } });
    ok++;
    console.log(`✓ ${r.docNo ?? r.erpDocId}: σειρά ${docSeries ?? "—"} · τύπος ${docFprms ?? "—"} · παραστατικό ${docFincode ?? "—"}`);
  }
  console.log(`\n${ok} ενημερώθηκαν, ${fail} απέτυχαν`);
  await db.$disconnect();
}
main().catch((e) => { console.error(e); process.exit(1); });
