import "dotenv/config";
import { db } from "../lib/db";
import { smartAdvisor } from "../lib/advisor/engine";
import { defaultSettings } from "../lib/cms/settings";
const QS = process.argv.slice(2);
(async () => {
  const ctx = { name: defaultSettings.advisor.name, commerce: defaultSettings.site.commerce, ...(process.env.WIDE ? { wider: true, picks: 6 } : {}) };
  for (const q of QS) {
    const t = Date.now();
    const r: any = await smartAdvisor({ q, thread: [], shown: [] } as any, ctx as any);
    console.log(`\n[${r?.understood?.join(" · ")}]\n=== ${q} (${Math.round((Date.now() - t) / 1000)}s)\n${r?.text}\n` + (r?.products ?? []).map((p: any) => `- ${p.title} · ${p.price}€`).join("\n"));
    const ids = (r?.products ?? []).map((p: any) => p.id);
    const specs = await db.spec.findMany({ where: { productId: { in: ids }, key: { in: ["RAM", "Μνήμη RAM", "Χωρητικότητα μπαταρίας", "Μπαταρία", "Επεξεργαστής", "Κάρτα γραφικών", "Αποθηκευτικός χώρος", "Εσωτερική μνήμη", "Κάμερα"] } }, select: { productId: true, key: true, value: true } });
    for (const s of specs) console.log(`   ${s.productId.slice(-5)} ${s.key}: ${s.value}`);
  }
  await db.$disconnect(); process.exit(0);
})();
