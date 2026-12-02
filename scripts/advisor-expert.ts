/**
 * Μνήμη του ειδικού ανά κατηγορία στο RAG — τι σημαίνει κάθε χαρακτηριστικό και ποιοι συνδυασμοί του (βλ. lib/advisor/expert-build.ts). Το ίδιο κάνει
 * καθημερινά η εργασία advisor-guides· εδώ για χειροκίνητη/πλήρη δημιουργία.
 *
 *   npm run advisor:expert                    # νέες + όσες άλλαξαν
 *   npm run advisor:expert -- --force         # όλες από την αρχή
 *   npm run advisor:expert -- --only <slug>   # μία
 */
import "dotenv/config";
import { db } from "../lib/db";
import { buildExpert } from "../lib/advisor/expert-build";

const args = process.argv.slice(2);
(async () => {
  const r = await buildExpert({ force: args.includes("--force"), only: args.includes("--only") ? args[args.indexOf("--only") + 1] : null, log: console.log });
  console.log(`\n${r.made} γράφτηκαν · ${r.kept} ίδιες · ${r.failed} απέτυχαν`);
  await new Promise((r) => setTimeout(r, 1500));
  await db.$disconnect(); process.exit(r.failed ? 1 : 0);
})();
