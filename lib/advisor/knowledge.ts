import "server-only";
import { swr } from "@/lib/cache/swr";
import { livePolicies } from "@/lib/data/fixtures/policies.live";
import { faqs, policies } from "@/lib/data/fixtures/content";
import { getServiceList } from "@/lib/services/catalog";
import { embedTexts } from "@/lib/vector/embed";
import { db } from "@/lib/db";
import { getSetting } from "@/lib/settings/store";
import { localRules } from "@/lib/delivery/routing";
import { BASE_CLASS_PRICES, CLASS_LABEL, type ShipClass } from "@/lib/shipping/ship-class";

/**
 * Η «γνώση καταστήματος» του Ερμή (RAG στη μνήμη): όροι, τρόποι αποστολής και πληρωμής, επιστροφές, απόρρητο, συχνές
 * ερωτήσεις και ο κατάλογος υπηρεσιών (εγκατάσταση, απόσυρση, επέκταση εγγύησης…) σε αποσπάσματα, με ευρετήριο BM25
 * στη μνήμη του server: η αναζήτηση γίνεται σε < 1 ms χωρίς κλήση σε εξωτερική υπηρεσία. Ξαναχτίζεται κάθε 10′ (ώστε
 * αλλαγές στις υπηρεσίες από τη διαχείριση να φαίνονται χωρίς deploy). Υβριδικό: BM25 (λέξεις) + embeddings (νόημα —
 * «σε πόσες μέρες έρχεται» βρίσκει «παραδίδονται σε 3–7 εργάσιμες»). Τα διανύσματα των αποσπασμάτων μένουν στη μνήμη
 * (υπολογίζονται μία φορά ανά κείμενο)· της ερώτησης ζητείται παράλληλα με το πρώτο βήμα του Ερμή. Χωρίς embeddings → μόνο BM25. Ποσά μεταφορικών ΔΕΝ βγαίνουν από εδώ —
 * μόνο από τη μηχανή του καλαθιού (actions.ts / shippingFor).
 */
export interface KnowledgeHit { title: string; text: string; href: string }
interface Chunk extends KnowledgeHit { terms: Map<string, number>; len: number; vec: number[] | null }

const SKIP = new Set(["cookies", "prosvasimotita", "oikonomika-stoixeia"]);
const STOP = new Set(["και", "για", "του", "της", "των", "την", "τον", "στο", "στη", "στην", "στον", "στα", "στις", "στους", "απο", "που", "με", "να", "θα", "ειναι", "μου", "σας", "μας", "ενα", "μια", "οι", "τα", "το", "η", "ο", "αν", "οτι", "πως", "ποσο", "ποσα", "ποια", "ποιο", "τι", "εχει", "εχω", "μπορω", "κατα", "δεν", "ή", "the", "κανω", "πωσ", "μπορειτε", "θελω", "εσεισ"]);
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ς/g, "σ");
/** Χονδρικό «θέμα» λέξης: τα ελληνικά κλίνονται στην κατάληξη — «επιστροφή/επιστροφές/επιστροφής» → «επιστρ». */
const terms = (s: string) => norm(s).split(/[^a-zα-ω0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)).map((w) => (w.length > 6 ? w.slice(0, 6) : w));

/** Σπάει μεγάλο κείμενο σε κομμάτια ~700 χαρακτήρων στα όρια προτάσεων. */
function pieces(text: string, max = 700): string[] {
  const out: string[] = []; let cur = "";
  for (const s of text.split(/(?<=[.;:!?·])\s+/)) {
    if (cur && cur.length + s.length > max) { out.push(cur); cur = ""; }
    cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}

const e2 = (cents: number) => `${(cents / 100).toLocaleString("el-GR", { minimumFractionDigits: cents % 100 ? 2 : 0 })} €`;

/**
 * Η ΙΣΧΥΟΥΣΑ πολιτική μεταφορικών, από τις ίδιες τιμές με το ταμείο (ρυθμίσεις «shipping», routing.ts, ship-class.ts) —
 * υπερισχύει του παλιού κειμένου «Τρόποι αποστολής» (8/9, παλιό site). Ποσά για συγκεκριμένο καλάθι: μόνο shippingFor.
 */
async function shippingPolicyDocs(): Promise<KnowledgeHit[]> {
  const [s, p] = await Promise.all([getSetting("shipping").catch(() => ({ data: {} as Record<string, unknown> })), getSetting("payments").catch(() => ({ data: {} as Record<string, unknown> }))]);
  const lr = localRules(s.data, 0), cod = p.data.codFee === "" || p.data.codFee == null || !Number.isFinite(Number(p.data.codFee)) ? 2 : Number(p.data.codFee); // ίδια προεπιλογή με το ταμείο (shippingRules)
  const table = (Object.keys(CLASS_LABEL) as ShipClass[]).map((c) => `${CLASS_LABEL[c]}: ${e2(BASE_CLASS_PRICES[c])}`).join(" · ");
  const T = "Πολιτική μεταφορικών eshop (ισχύει από 27/11/2026)", href = "/tropoi-apostolis";
  return [
    `Η αξία του καλαθιού δεν αλλάζει τα μεταφορικά: δεν υπάρχει «δωρεάν από X €». Το ταμείο υπολογίζει τα μεταφορικά μόλις ο πελάτης γράψει Τ.Κ. και διεύθυνση. Η παραλαβή από κατάστημα (Παραλαβή με ένα κλικ) είναι πάντα δωρεάν.`,
    `Παράδοση στο σπίτι, και στην Αττική: μετράμε τα οδικά χιλιόμετρα από το κοντινότερο συνεργαζόμενο κατάστημα Euronics ως τη διεύθυνση. Έως ${lr.freeKm} χλμ: σου το φέρνει δωρεάν το κατάστημα και σε καλεί για ημέρα και ώρα. Από ${lr.freeKm} έως ${lr.courierKm} χλμ: courier με χρέωση από το κατάστημα. Πιο μακριά ή χωρίς κατάστημα κοντά: courier με χρέωση από τα κεντρικά. Το courier χρεώνεται πάντα, εκτός αν μια προσφορά δίνει δωρεάν μεταφορικά. Η τιμή courier είναι της ASAP για το βάρος και την περιοχή.`,
    `Μεγάλες συσκευές που δεν πάνε με courier (πάνω από 30 κιλά ή πλευρά πάνω από 150 εκ.: ψυγεία, πλυντήρια, στεγνωτήρια, κουζίνες, κλιματιστικά, ηλιακοί, εντοιχιζόμενα, μεγάλες τηλεοράσεις): τις φέρνει το κοντινότερο κατάστημα, δωρεάν έως ${lr.freeKm} χλμ οδικώς. Πιο μακριά (έως ${lr.maxKm} χλμ από το κατάστημα) ή από τα κεντρικά, όταν δεν υπάρχει κατάστημα σε ${lr.maxKm} χλμ, ισχύει ο πίνακας χρέωσης ανά κατηγορία προϊόντος: ${table}. Για δεύτερο τεμάχιο ίδιας κατηγορίας: μισή τιμή.`,
    `Αττική: Κανονική παράδοση euronics ή ASAP Express (γρήγορη παράδοση με χρέωση, τιμή της ASAP για τη διεύθυνση).`,
    `Μικρά νησιά χωρίς συμφωνημένη τιμή, ή μεγάλη συσκευή όταν ο χάρτης δεν βρίσκει τη διεύθυνση: η παραγγελία γίνεται χωρίς πληρωμή μεταφορικών και σε καλούμε για να τα συμφωνήσουμε.`,
    cod ? `Αντικαταβολή: χρέωση ${cod.toLocaleString("el-GR")} €.` : "Αντικαταβολή: χωρίς επιπλέον χρέωση.",
  ].map((text) => ({ title: T, text, href }));
}

/** Τα ενεργά καταστήματα ανά πόλη (διεύθυνση, τηλέφωνο, τι εξυπηρετούν) — για «έχετε κατάστημα στη Λάρισα;». */
async function storeDocs(): Promise<KnowledgeHit[]> {
  const SV: Record<string, string> = { "click-collect": "παραλαβή παραγγελιών eshop", installation: "εγκατάσταση", "service-point": "service" };
  const rows = await db.store.findMany({ where: { active: true }, select: { name: true, address: true, city: true, region: true, phone: true, services: true, slug: true }, orderBy: [{ region: "asc" }, { city: "asc" }] }).catch(() => []);
  const by = new Map<string, typeof rows>();
  for (const r of rows) { const k = `${r.region ?? ""}|${r.city}`; by.set(k, [...(by.get(k) ?? []), r]); }
  return [...by.entries()].map(([k, list]) => {
    const [region, city] = k.split("|");
    return { title: `Καταστήματα Euronics › ${city}${region ? ` (${region})` : ""}`, href: list.length === 1 ? `/katastimata/${list[0].slug}` : "/katastimata",
      text: list.map((r) => `${r.name}, ${r.address}, ${r.city}${r.phone ? `, τηλ. ${r.phone}` : ""}${Array.isArray(r.services) && r.services.length ? ` — ${(r.services as string[]).map((x) => SV[x] ?? x).join(", ")}` : ""}`).join(" · ") };
  });
}

async function build() {
  const docs: KnowledgeHit[] = [...(await shippingPolicyDocs()), ...(await storeDocs())];
  const pols = [...livePolicies, ...policies.filter((p) => !livePolicies.some((l) => l.slug === p.slug))].filter((p) => !SKIP.has(p.slug));
  for (const p of pols) for (const s of p.sections) for (const t of pieces(s.body.join(" "))) docs.push({ title: `${p.title} › ${s.title}`, text: t, href: `/${p.slug}` });
  for (const f of faqs) docs.push({ title: `Συχνές ερωτήσεις › ${f.group}`, text: `${f.q} ${f.a}`, href: `/syxnes-erotiseis#${encodeURIComponent(f.group)}` });
  for (const s of await getServiceList().catch(() => [])) {
    const head = `${s.blurb}${s.priceFrom ? ` Από ${s.priceFrom} €.` : ""}`;
    for (const t of pieces([head, s.body ?? "", s.steps?.length ? `Πώς γίνεται: ${s.steps.join(" · ")}` : ""].filter(Boolean).join(" "))) docs.push({ title: `Υπηρεσία › ${s.title}`, text: t, href: `/ypiresies/${s.slug}` });
    for (const f of s.faq ?? []) docs.push({ title: `Υπηρεσία › ${s.title}`, text: `${f.q} ${f.a}`, href: `/ypiresies/${s.slug}` });
  }
  const chunks: Chunk[] = docs.map((d) => {
    const tf = new Map<string, number>(), ws = terms(`${d.title} ${d.title} ${d.text}`); // ο τίτλος μετράει διπλά
    for (const w of ws) tf.set(w, (tf.get(w) ?? 0) + 1);
    return { ...d, terms: tf, len: ws.length, vec: null as number[] | null };
  });
  // διανύσματα: μόνο για κείμενα που δεν έχουν ήδη (cache ανά κείμενο ζει όσο η διεργασία)
  const todo = chunks.filter((c) => !VECS.has(c.title + c.text));
  for (let i = 0; i < todo.length; i += 100) {
    const part = todo.slice(i, i + 100);
    const r = await embedTexts(part.map((c) => `${c.title}\n${c.text}`)).catch(() => null);
    if (!r) break;
    part.forEach((c, j) => VECS.set(c.title + c.text, r.vectors[j]));
  }
  for (const c of chunks) c.vec = VECS.get(c.title + c.text) ?? null;
  const df = new Map<string, number>();
  for (const c of chunks) for (const w of c.terms.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const avg = chunks.reduce((a, c) => a + c.len, 0) / Math.max(1, chunks.length);
  return { chunks, df, avg };
}
const VECS = new Map<string, number[]>();
const index = swr(build, 10 * 60_000);
const cos = (a: number[], b: number[]) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] * a[i]; y += b[i] * b[i]; } return d / (Math.sqrt(x * y) || 1); };

/** Το διάνυσμα της ερώτησης — ξεκίνα το νωρίς (παράλληλα με άλλη δουλειά) και δώσ' το στο searchKnowledge. */
export const embedQuery = (q: string): Promise<number[] | null> => embedTexts([q]).then((r) => r.vectors[0] ?? null).catch(() => null);

/** Τα k πιο σχετικά αποσπάσματα (BM25). Κενό όταν τίποτα δεν ταιριάζει ουσιαστικά. */
export async function searchKnowledge(q: string, k = 5, qvec?: Promise<number[] | null>): Promise<KnowledgeHit[]> {
  const [{ chunks, df, avg }, v] = await Promise.all([index(), qvec ?? Promise.resolve(null)]);
  const qs = [...new Set(terms(q))];
  if (!qs.length && !v) return [];
  const N = chunks.length, K1 = 1.2, B = 0.75;
  const scored = chunks.map((c) => {
    let s = 0;
    for (const w of qs) {
      const f = c.terms.get(w); if (!f) continue;
      const n = df.get(w)!;
      s += Math.log(1 + (N - n + 0.5) / (n + 0.5)) * (f * (K1 + 1)) / (f + K1 * (1 - B + B * c.len / avg));
    }
    // υβριδικό: το νόημα (συνημίτονο 0–1) μετρά κύρια, οι κοινές σπάνιες λέξεις δίνουν ώθηση
    const sim = v && c.vec ? cos(v, c.vec) : null;
    return { c, s: sim === null ? s : sim + Math.min(s, 10) * 0.02 };
  }).filter((x) => x.s > (v ? 0.36 : 1.5)).sort((a, b) => b.s - a.s).slice(0, k);
  return scored.map(({ c }) => ({ title: c.title, text: c.text, href: c.href }));
}
