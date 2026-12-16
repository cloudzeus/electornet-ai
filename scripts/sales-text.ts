/**
 * «Για ποιον είναι» — τρεις προτάσεις πωλητή ανά πωλήσιμο προϊόν (lib/vector/sales-text.ts).
 *
 *   npx tsx --conditions=react-server scripts/sales-text.ts --stats          # πόσα έχουν γραφτεί
 *   npx tsx --conditions=react-server scripts/sales-text.ts --limit 50       # γράψε 50 (δοκιμή)
 *   npx tsx --conditions=react-server scripts/sales-text.ts --all            # γράψε ό,τι λείπει
 *   npx tsx --conditions=react-server scripts/sales-text.ts --show SET-626   # δες ένα
 *
 * Μετά το γέμισμα χρειάζεται πέρασμα ευρετηρίου για να μπουν τα κείμενα στα έγγραφα:
 *   npx tsx --conditions=react-server scripts/reindex-vector.ts
 */
import "dotenv/config";
import { db } from "../lib/db";
import { refreshSalesText, salesTextStats, SALES_KIND } from "../lib/vector/sales-text";

const arg = (name: string) => { const i = process.argv.indexOf(name); return i >= 0 ? process.argv[i + 1] : null; };

async function main() {
  const show = arg("--show");
  if (show) {
    const d = await db.vectorDoc.findFirst({ where: { kind: SALES_KIND, refId: show }, select: { title: true, text: true } });
    console.log(d ? `${d.title}\n\n${d.text}` : `Δεν υπάρχει κείμενο για ${show}.`);
  } else if (process.argv.includes("--stats")) {
    const s = await salesTextStats();
    console.log(`Γραμμένα: ${s.written} από ${s.listed} πωλήσιμα (${Math.round((s.written / Math.max(1, s.listed)) * 100)} %)`);
  } else {
    const limit = process.argv.includes("--all") ? 99999 : Number(arg("--limit") ?? 50);
    console.log(`Γράφω έως ${limit === 99999 ? "όσα λείπουν" : limit}…`);
    const t0 = Date.now();
    let last = 0;
    const r = await refreshSalesText(limit, (done, total) => {
      if (done - last >= 80 || done === total) { last = done; console.log(`  ${done}/${total}`); }
    });
    console.log(`\nΕλέγχθηκαν ${r.checked} · νέα ${r.written} · αμετάβλητα ${r.kept} · αποτυχίες ${r.failed} · μένουν ${r.remaining}`);
    console.log(`Κόστος $${r.costUsd.toFixed(4)} · ${((Date.now() - t0) / 1000).toFixed(0)} δευτ.`);
    if (r.written) console.log("Τρέξε τώρα: npx tsx --conditions=react-server scripts/reindex-vector.ts");
  }
  await db.$disconnect();
}
main().catch(async (e) => { console.error("ΣΦΑΛΜΑ:", e instanceof Error ? e.message : e); await db.$disconnect(); process.exit(1); });
