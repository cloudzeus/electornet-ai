/**
 * Εκπαιδεύει τον Ερμή: γράφει τον οδηγό αγοράς κάθε κατηγορίας στον πίνακα AdvisorGuide (βλ. lib/advisor/guides-build.ts).
 * Το ίδιο κάνει καθημερινά η εργασία advisor-guides· εδώ για χειροκίνητη/πλήρη εκπαίδευση.
 *
 *   npm run advisor:guides                    # νέες + όσες άλλαξαν
 *   npm run advisor:guides -- --force         # όλες από την αρχή
 *   npm run advisor:guides -- --only <slug>   # μία
 */
import "dotenv/config";
import { db } from "../lib/db";
import { buildGuides } from "../lib/advisor/guides-build";

const args = process.argv.slice(2);
(async () => {
  const r = await buildGuides({ force: args.includes("--force"), only: args.includes("--only") ? args[args.indexOf("--only") + 1] : null, log: console.log });
  console.log(`\n${r.made} γράφτηκαν · ${r.kept} ίδιοι · ${r.failed} απέτυχαν`);
  await db.$disconnect(); process.exit(r.failed ? 1 : 0);
})();
