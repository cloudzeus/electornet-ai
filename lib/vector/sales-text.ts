import "server-only";
import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { chat } from "@/lib/ai/openrouter";
import { LISTED } from "@/lib/data/db-catalog";

/**
 * «Για ποιον είναι»: τρεις προτάσεις ανά πωλήσιμο προϊόν, γραμμένες με τα λόγια του πελάτη
 * (υπνοδωμάτιο, οικογένεια, αθόρυβο) αντί για τη γλώσσα του δελτίου (57 dB, 550 m³/h).
 *
 * Γιατί υπάρχει: το έγγραφο του προϊόντος είναι τεχνικό δελτίο, οπότε η αναζήτηση με ομοιότητα δεν
 * βρίσκει την ανάγκη. Μετρημένο σε 50 κλιματιστικά: σωστό μέγεθος συσκευής για τον χώρο 56 % → 72 %.
 *
 * Πού ζει: στον ίδιο πίνακα `VectorDoc`, με kind «sales-text» και refId τον κωδικό του προϊόντος —
 * χωρίς διάνυσμα και με stale=false, ώστε το `embedStale` να μην το αγγίζει (το κείμενο μπαίνει μέσα
 * στο έγγραφο του προϊόντος, δεν ψάχνεται μόνο του). Το `hash` κρατά από τι παρήχθη: όσο δεν αλλάζει
 * η πηγή, δεν ξαναπληρώνουμε AI.
 */
export const SALES_KIND = "sales-text";

/** Ό,τι θρέφει το κείμενο. Αλλαγή εδώ σημαίνει καινούργιο κείμενο — τίποτε άλλο δεν το ακυρώνει. */
const SOURCE_VERSION = "v2";

const PROMPT = `Είσαι έμπειρος πωλητής ηλεκτρικών ειδών σε φυσικό κατάστημα.
Γράφεις ΑΚΡΙΒΩΣ τρεις σύντομες προτάσεις στα ελληνικά που λένε ΓΙΑ ΠΟΙΟΝ είναι και ΤΙ ΔΟΥΛΕΙΑ κάνει το προϊόν,
με τα λόγια που θα χρησιμοποιούσε ο πελάτης.

Αν η επιλογή εξαρτάται από τον χώρο (κλιματιστικό, τηλεόραση, ψυγείο, πλυντήριο, φούρνος, σκούπα, αφυγραντήρας),
πες σε τι χώρο ταιριάζει: υπνοδωμάτιο, σαλόνι, παιδικό δωμάτιο, γραφείο, μονοκατοικία, φοιτητικό, πόσα τετραγωνικά,
οικογένεια πόσων ατόμων. Μετάφρασε τα νούμερα σε χρήση: τα κιλά πλυντηρίου σε άτομα, οι ίντσες σε απόσταση θέασης,
τα BTU σε τετραγωνικά (9.000 για 10-15 τμ, 12.000 για 15-22 τμ, 18.000 για 25-35 τμ, 24.000 για 35-45 τμ),
τα ντεσιμπέλ σε «αθόρυβο ή όχι».

Αν ο χώρος ΔΕΝ παίζει ρόλο (εργαλείο κουζίνας, σκεύος, αξεσουάρ, μικροσυσκευή χειρός, καλώδιο, βάση),
μην αναφέρεις καθόλου τετραγωνικά ή μέγεθος χώρου: πες μόνο ποιος το χρειάζεται και για ποια δουλειά.

ΠΟΤΕ μην πεις τι ΔΕΝ είναι ή για ποιον ΔΕΝ κάνει — μόνο θετικές διατυπώσεις.
Μόνο ό,τι προκύπτει από τα στοιχεία: ποτέ δική σου εικασία, καμία υπερβολή, κανένα «κορυφαίο» ή «ιδανικό για όλους».
Χωρίς τίτλους, χωρίς κουκκίδες, χωρίς τιμή. Μόνο οι τρεις προτάσεις.`;

export interface SalesTextResult { checked: number; written: number; kept: number; failed: number; costUsd: number; remaining: number }

/**
 * Γράφει ό,τι λείπει ή άλλαξε, το πολύ `limit` προϊόντα ανά κλήση. Στο cron τρέχει με μικρό όριο
 * (το πρώτο γέμισμα όλου του καταλόγου γίνεται χειροκίνητα με `scripts/sales-text.ts`).
 */
export async function refreshSalesText(limit = 150, onProgress?: (done: number, total: number) => void): Promise<SalesTextResult> {
  const out: SalesTextResult = { checked: 0, written: 0, kept: 0, failed: 0, costUsd: 0, remaining: 0 };
  const have = new Map((await db.vectorDoc.findMany({ where: { kind: SALES_KIND }, select: { refId: true, hash: true } })).map((d) => [d.refId, d.hash]));

  // Ποια χρειάζονται γράψιμο. Τα χαρακτηριστικά είναι βαριά (~19MB για όλον τον κατάλογο), οπότε διαβάζονται
  // ανά σελίδα και η ανάγνωση σταματά μόλις βρεθούν όσα θα γραφτούν — στο cron αυτό είναι 150, όχι 2.371.
  const todo: { code: string; title: string; source: string; hash: string }[] = [];
  let cursor: string | undefined;
  for (;;) {
    const rows = await db.product.findMany({
      where: LISTED, take: 300, ...(cursor ? { skip: 1, cursor: { erpCode: cursor } } : {}),
      select: { erpCode: true, title: true, category: { select: { name: true } }, specs: { select: { key: true, value: true }, take: 40 } },
      orderBy: { erpCode: "asc" },
    });
    if (!rows.length) break;
    cursor = rows[rows.length - 1].erpCode;
    out.checked += rows.length;
    for (const p of rows) {
      const code = p.erpCode;
      // Μόνο χαρακτηριστικά με τιμή: τα κενά δεν λένε τίποτα στο AI και αλλάζουν χωρίς λόγο το hash
      const facts = p.specs.filter((s) => s.value?.trim()).map((s) => `${s.key}: ${s.value}`);
      const source = [p.title, p.category.name, ...facts].join("\n");
      const hash = createHash("sha256").update(`${SOURCE_VERSION}|${source}`).digest("hex");
      // Λιγότερα από τρία χαρακτηριστικά: δεν υπάρχει υλικό για πρόταση πωλητή, θα έβγαινε εικασία
      if (have.get(code) === hash || facts.length < 3) { out.kept++; continue; }
      todo.push({ code, title: p.title, source, hash });
    }
    if (todo.length >= limit) break;
  }

  // Ο βρόχος σταμάτησε στο όριο, οπότε αυτό είναι «τουλάχιστον τόσα», όχι το ακριβές υπόλοιπο
  out.remaining = Math.max(0, todo.length - limit);

  const one = async (t: (typeof todo)[number]) => {
    try {
      const r = await chat({
        feature: "sales-text", model: "fast", maxTokens: 260, temperature: 0.3, reasoning: "off",
        messages: [{ role: "system", content: PROMPT }, { role: "user", content: t.source.slice(0, 2200) }],
      });
      out.costUsd += r.costUsd;
      const text = r.text.trim();
      if (!text) { out.failed++; return; }
      await db.vectorDoc.upsert({
        where: { kind_refId: { kind: SALES_KIND, refId: t.code } },
        create: { kind: SALES_KIND, refId: t.code, title: t.title.slice(0, 200), text, hash: t.hash, stale: false },
        update: { title: t.title.slice(0, 200), text, hash: t.hash, stale: false },
      });
      out.written++;
    } catch { out.failed++; }
  };
  // Παρτίδες των 8: σειριακά τα 2.371 θέλουν 3,5 ώρες. Όχι περισσότερα — ο πάροχος κόβει.
  const batch = todo.slice(0, limit);
  for (let i = 0; i < batch.length; i += 8) {
    await Promise.all(batch.slice(i, i + 8).map(one));
    onProgress?.(out.written + out.failed, batch.length);
  }
  return out;
}

/** Τα κείμενα για μια σελίδα προϊόντων — όπως η βιτρίνα, ανά σελίδα και όχι όλα μαζί (μνήμη). */
export async function loadSalesText(codes: string[]): Promise<Map<string, string>> {
  if (!codes.length) return new Map();
  const rows = await db.vectorDoc.findMany({ where: { kind: SALES_KIND, refId: { in: codes } }, select: { refId: true, text: true } });
  return new Map(rows.map((r) => [r.refId, r.text]));
}

export async function salesTextStats() {
  const [written, listed] = await Promise.all([
    db.vectorDoc.count({ where: { kind: SALES_KIND } }),
    db.product.count({ where: LISTED }),
  ]);
  return { written, listed };
}
