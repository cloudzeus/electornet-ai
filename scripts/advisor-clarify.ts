/**
 * Διευκρινιστικές ερωτήσεις του Ερμή ανά κατηγορία στο RAG (βλ. lib/advisor/clarify-build.ts). Το ίδιο κάνει
 * καθημερινά η εργασία advisor-guides· εδώ για χειροκίνητη/πλήρη δημιουργία.
 *
 *   npm run advisor:clarify                    # νέες + όσες άλλαξαν
 *   npm run advisor:clarify -- --force         # όλες από την αρχή
 *   npm run advisor:clarify -- --only <slug>   # μία
 */
import "dotenv/config";
import { db } from "../lib/db";
import { buildClarify } from "../lib/advisor/clarify-build";

const args = process.argv.slice(2);
(async () => {
  const r = await buildClarify({ force: args.includes("--force"), only: args.includes("--only") ? args[args.indexOf("--only") + 1] : null, log: console.log });
  console.log(`\n${r.made} γράφτηκαν · ${r.kept} ίδιες · ${r.failed} απέτυχαν`);
  await new Promise((r) => setTimeout(r, 1500));
  await db.$disconnect(); process.exit(r.failed ? 1 : 0);
})();
