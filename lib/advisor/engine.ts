import "server-only";
import { pickDims } from "@/lib/catalog/dimensions";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { chat, getAi, overBudget, parseJson } from "@/lib/ai/openrouter";
import { AsyncLocalStorage } from "node:async_hooks";
import { catalogTree, dbProductsByIds, hrefOf, LISTED, SHOP_SOURCES, type CatNode } from "@/lib/data/db-catalog";
import { rankCandidates } from "./rank";
import { indexSpecs, productPasses, titlePasses, type SpecCriterion, type SpecKeyInfo } from "./spec-criteria";
import { saveToList, shippingFor, type SaveAnswer, type ShippingAnswer } from "./actions";
import { guideRules, guidesText, type GuideRule } from "./guides";
import { embedQuery, searchKnowledge, type KnowledgeHit } from "./knowledge";
import { searchVector } from "@/lib/vector/index";
import { dimsFor, fitMattersFor } from "@/lib/data/dims";
import { fitVerdict, type MySpace } from "@/lib/space/fit";
import type { Product } from "@/lib/data/types";
import type { AdvisorAnswer } from "./answer";

/** όλα τα ενεργά είδη του SoftOne με φωτογραφία, με ή χωρίς απόθεμα (και όσα δεν πωλούνται μόνα τους ή δεν πέρασαν τον έλεγχο πληρότητας) */
const WIDE: Prisma.ProductWhereInput = { source: { in: SHOP_SOURCES }, active: true, media: { some: { kind: "image", hidden: false } } };
const scope = new AsyncLocalStorage<Prisma.ProductWhereInput>();
/** ο κατάλογος που βλέπει αυτή η ερώτηση */
const listed = () => scope.getStore() ?? LISTED;
import { nearestStores, type NearResult } from "./stores";
import { recall, remember } from "./memory";
import { clarifyFor } from "./clarify";
import { expertBySlug, expertText, profilesOf } from "./expert";

/**
 * Ο Ερμής πάνω στον πραγματικό κατάλογο. Το LLM ΔΕΝ «ξέρει» προϊόντα: καταλαβαίνει τη συζήτηση, ερευνά και εξηγεί —
 * τα προϊόντα, οι τιμές, το απόθεμα και τα χαρακτηριστικά έρχονται ΜΟΝΟ από τη βάση μας.
 *
 * Μία ΣΥΖΗΤΗΣΗ, όχι ανεξάρτητες ερωτήσεις: ο πελάτης στέλνει το νήμα (τι είπε, τι απάντησε ο Ερμής, ποια προϊόντα του
 * δείχτηκαν) και τη συσσωρευμένη κατάσταση. «Από αυτά ποιο είναι πιο αθόρυβο;» απαντιέται πάνω σε ΑΥΤΑ, «το Toyotomi που
 * είδα» βρίσκεται στα ήδη δειγμένα, οι απαιτήσεις («30 τ.μ.», «οικονομικό») κρατιούνται γύρο με γύρο.
 *
 *   1. understand  (γρήγορο)  νήμα + κατάσταση → νέες συνολικές απαιτήσεις, τύποι από τη λίστα, εστίαση (νέα έρευνα ή τα δειγμένα)
 *   2. mapNeeds    (γρήγορο)  ανάγκες → ΤΙΜΕΣ φίλτρων που έχει όντως ο τύπος
 *   3. retrieve    (βάση)     φίλτρα SQL + pgvector → έως 30 υποψήφια με σύντομο δελτίο
 *   4. shortlist   (γρήγορο)  έρευνα: από τα 30 κρατά ≤ 6 με αιτιολογία — εδώ μπαίνει η τεχνογνωσία (τ.μ. → BTU, άτομα → κιλά)
 *   5. compose     (κύριο)    ΠΛΗΡΕΣ δελτίο των 6 (όλη η περιγραφή, φίλτρα, ετικέτα, διαστάσεις) → έως 3 με τεκμηρίωση
 *
 * Κάθε βήμα έχει ντετερμινιστική εφεδρεία. Χωρίς κατάλογο στη βάση επιστρέφει null (ο καλών πέφτει στο demo).
 */
export interface Turn { role: "user" | "advisor"; text: string; products?: string[] }
export interface AdvisorState { types: number[]; typeNames: string[]; brands: string[]; minPrice: number | null; maxPrice: number | null; maxWidth: number | null; maxHeight: number | null; maxDepth: number | null; inStockOnly: boolean; needs: string[]; priority: "price" | "quality" | "energy" | "quiet" | null; sizing: string | null; /** διεύθυνση / περιοχή / Τ.Κ. που έδωσε ο πελάτης — για το κοντινότερο κατάστημα */ place?: string | null }
export interface AdvisorInput { q: string; thread?: Turn[]; shown?: string[]; state?: AdvisorState | null; prev?: string; space?: MySpace | null; pid?: string }
export interface AdvisorContext { name: string; /** και τα ανενεργά με απόθεμα (μόνο η σκηνή του Ερμή — το site δείχνει ό,τι δημοσιεύεται) */ wider?: boolean; /** πόσες προτάσεις (3 στο site, 6 στη σκηνή) */ picks?: number; /** τιμή kWh για εκτίμηση κόστους λειτουργίας */ kwhPrice?: number; /** μπορεί να αποθηκεύει σε λίστες του πελάτη (μόνο το site — όχι η σκηνή) */ lists?: boolean; /** σελίδα δοκιμών της διαχείρισης: true/false παρακάμπτει τον διακόπτη «Απαντήσεις με AI» (το ημερήσιο όριο κόστους ισχύει πάντα) */ ai?: boolean; commerce: { returnDays: number; warrantyYears: number; maxInstalments: number; noCardInstalments: { min: number; max: number; months: number }; codMax: number; codFee: number; clickCollectHours: number } }
export type AdvisorReply = AdvisorAnswer & { state: AdvisorState; shown: string[]; /** από τη μνήμη: όλη η απάντηση ή μόνο η κατανόηση (lib/advisor/memory.ts) */ fromMemory?: "answer" | "understanding"; /** ό,τι έβαλε ο Ερμής στις λίστες (ο browser το περνά και στα αγαπημένα της συσκευής) */ saved?: { ids: string[]; signedIn: boolean; list: string | null } };

/** Τα βήματα κατανόησης και έρευνας θέλουν ταχύτητα, όχι ευγλωττία: μικρό γρήγορο μοντέλο (αλλάζει με ADVISOR_ROUTER_MODEL). Η απάντηση γράφεται από το κύριο. */
const ROUTER = process.env.ADVISOR_ROUTER_MODEL || "google/gemini-3.5-flash-lite";
/** Η απάντηση: ρητό, δοκιμασμένο μοντέλο — ο αυτόματος δρομολογητής του OpenRouter επιστρέφει πότε-πότε κενό σε δομημένο JSON. */
const WRITER = process.env.ADVISOR_MODEL || "google/gemini-3.8-flash";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/ς/g, "σ");
const clean = (label: string) => label.replace(/\s*\([^)]*\)/, "").trim();
const eur = (n: number) => `${n.toLocaleString("el-GR", { maximumFractionDigits: 2 })} €`;
const EMPTY_STATE: AdvisorState = { types: [], typeNames: [], brands: [], minPrice: null, maxPrice: null, maxWidth: null, maxHeight: null, maxDepth: null, inStockOnly: false, needs: [], priority: null, sizing: null, place: null };

/**
 * Τεχνογνωσία πωλητή — ΟΧΙ δεδομένα προϊόντων: πώς μεταφράζεται η ανάγκη σε μέγεθος. Το μοντέλο τη χρησιμοποιεί για να
 * ζητήσει τα σωστά φίλτρα και να κρίνει τα υποψήφια, ποτέ για να «θυμηθεί» προϊόντα.
 */
const EXPERTISE = `ΤΕΧΝΟΓΝΩΣΙΑ ΠΩΛΗΤΗ (Ελλάδα) — για διαστασιολόγηση και για να ΕΞΗΓΕΙΣ τι σημαίνει κάθε νούμερο· ποτέ για να «θυμηθείς» προϊόντα
ΚΛΙΜΑΤΙΣΤΙΚΑ
- Μέγεθος: ~350 BTU/τ.μ. σε κανονικό χώρο· +20–30 % σε ρετιρέ, νότιο, μεγάλα τζάμια, κακή μόνωση, ύψος οροφής > 3 μ. Έως 15 τ.μ. → 9.000 · 15–25 → 12.000 · 25–35 → 18.000 · 35–50 → 24.000. Μικρότερο από όσο πρέπει = δουλεύει συνέχεια στο φουλ και καίει· πολύ μεγαλύτερο = ανοιγοκλείνει και δεν αφυγραίνει.
- Inverter: ρυθμίζει την ισχύ αντί να ανοιγοκλείνει → 30–50 % λιγότερο ρεύμα, σταθερή θερμοκρασία, πιο αθόρυβο. Σήμερα σχεδόν όλα είναι inverter.
- Οικονομία: κλάση ΨΥΞΗΣ (A+++ κορυφή) και SEER (όσο ψηλότερο τόσο καλύτερο: 6,1 = A++, 8,5+ = A+++). Για ΘΕΡΜΑΝΣΗ τον χειμώνα μετράει το SCOP (4,0 = A+, 4,6 = A++, 5,1+ = A+++) και η κλάση θέρμανσης — ένα καλό inverter θερμαίνει 3–4 φορές φθηνότερα από ηλεκτρική θερμάστρα ίδιας απόδοσης.
- Κόστος λειτουργίας: kWh τον χρόνο (ετήσια κατανάλωση ψύξης / θέρμανσης από την ετικέτα) × τιμή kWh = € τον χρόνο. Αν λείπει, εκτίμηση: (BTU ÷ 3.412) ÷ SEER × ώρες χρήσης.
- Θόρυβος: ηχητική ισχύς ή στάθμη εσωτερικής μονάδας σε dB· 19–25 dB στο χαμηλό = ψίθυρος (υπνοδωμάτιο), 35–45 = ήσυχο δωμάτιο, 50+ = συζήτηση. Η ΕΞΩΤΕΡΙΚΗ μονάδα (50–65 dB) ενδιαφέρει τον γείτονα και το μπαλκόνι.
- Λειτουργίες που αξίζουν: Wi-Fi (άναμμα από το κινητό πριν φτάσεις), ιονιστής / φίλτρα (αλλεργίες), Follow me (αισθητήρας στο τηλεχειριστήριο), λειτουργία ύπνου, αυτοκαθαρισμός. Ψυκτικό R32 = το σύγχρονο, πιο οικολογικό.
- Εγκατάσταση: γίνεται από τεχνικό του καταστήματος· περιλαμβάνει συνήθως έως 3 μ. σωλήνα, βάσεις, τρύπα στον τοίχο· επιπλέον μέτρα, σκαλωσιά ή μετακίνηση παλιού χρεώνονται ξεχωριστά. Η εξωτερική μονάδα θέλει μπαλκόνι ή τοίχο με αέρα.
ΤΗΛΕΟΡΑΣΕΙΣ
- Μέγεθος: απόσταση θέασης σε μέτρα × 20–25 ≈ ίντσες (2 μ. → 43–50", 2,5 μ. → 55–65", 3 μ. → 65–75"). Στο 4K μπορείς να κάτσεις πιο κοντά χωρίς να φαίνονται pixel.
- Panel: OLED = τέλειο μαύρο, άπειρη αντίθεση, ιδανικό για σκοτεινό σαλόνι και ταινίες, πιο ακριβό· QLED / Mini LED = πολύ φωτεινό, καλύτερο για φωτεινό δωμάτιο και μέρα, ανθεκτικό· απλό LED (Direct LED / Edge) = οικονομικό, για δεύτερη τηλεόραση ή κουζίνα.
- Ανάλυση: 4K είναι το στάνταρ από 43" και πάνω· 8K μόνο σε πολύ μεγάλες, χωρίς 8K περιεχόμενο. HDR (Dolby Vision, HDR10+) = πιο ζωντανά χρώματα, κάνει διαφορά σε Netflix / Disney+.
- Gaming (PS5, Xbox, PC): 120 Hz φυσικός ρυθμός ανανέωσης + HDMI 2.1 + VRR / ALLM = ομαλή εικόνα χωρίς σκίσιμο· 60 Hz αρκεί για απλή χρήση.
- Smart: webOS (LG), Tizen (Samsung), Google TV / Android TV (Sony, TCL, Hisense, Philips) — όλα έχουν Netflix, YouTube, ERTflix· το Google TV έχει τα περισσότερα apps. Δέκτης DVB-T2 = ψηφιακή κεραία χωρίς αποκωδικοποιητή· DVB-S2 = δορυφορικό.
- Ήχος: 20 W = επαρκής για δωμάτιο· για σαλόνι / ταινίες αξίζει soundbar. Κατανάλωση: kWh ανά 1.000 ώρες (SDR) × ώρες × τιμή kWh = κόστος· μια 55" καίει περίπου 70–100 kWh/1.000 ώρες.
- Τοποθέτηση: VESA (π.χ. 300 × 300 mm) = ποια βάση τοίχου ταιριάζει· πλάτος με βάση για το έπιπλο.
- Πλυντήριο ρούχων: 1–2 άτομα → 6–7 kg · 3–4 → 8–9 kg · 5+ → 10 kg και πάνω. Αθόρυβο: ≤ 72 dB στο στύψιμο, μοτέρ inverter.
- Ψυγείο: 1–2 άτομα → 200–300 λίτρα · 3–4 → 300–400 · 5+ → 400+. No Frost = χωρίς απόψυξη.
- Τηλεόραση: απόσταση θέασης σε μέτρα × 20–25 ≈ ίντσες (2 μ. → 43–50", 2,5 μ. → 55–65", 3 μ. → 65–75"). OLED για σκοτεινό δωμάτιο, QLED/Mini LED για φωτεινό.
- Πλυντήριο πιάτων: 45 εκ. → 9–10 σερβίτσια (1–2 άτομα), 60 εκ. → 12–15 σερβίτσια. Αθόρυβο ≤ 44 dB.
- Στεγνωτήριο: αντλία θερμότητας = μισή κατανάλωση από συμπύκνωσης. Κιλά όσα και το πλυντήριο.`;

// ---------- 1. Κατανόηση ----------

interface TypeRow { i: number; node: CatNode; path: CatNode[]; label: string; hint: string }
const hintCache = new Map<boolean, { at: number; v: Map<string, string> }>();
/** Τι ΠΩΛΕΙΤΑΙ κάτω από κάθε τύπο, από τους τίτλους των προϊόντων του: οι «Φριτέζες» είναι air fryers, τα «Handsfree Bluetooth» earbuds. */
async function typeHints(): Promise<Map<string, string>> {
  const wide = !!scope.getStore(), hc = hintCache.get(wide);
  if (hc && Date.now() - hc.at < 30 * 60_000) return hc.v;
  const rows = await db.product.findMany({ where: listed(), select: { categoryId: true, title: true, brand: { select: { name: true } } } });
  const by = new Map<string, { n: number; words: Map<string, number> }>();
  for (const r of rows) {
    const e = by.get(r.categoryId) ?? { n: 0, words: new Map<string, number>() }; e.n++;
    const brand = norm(r.brand.name);
    for (const w of new Set(norm(r.title).split(/[^a-zα-ω]+/).filter((x) => x.length >= 4 && x !== brand))) e.words.set(w, (e.words.get(w) ?? 0) + 1);
    by.set(r.categoryId, e);
  }
  const v = new Map([...by.entries()].map(([id, e]) => [id, [...e.words.entries()].filter(([, c]) => c >= Math.max(3, e.n * 0.12)).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([w]) => w).join(", ")]));
  hintCache.set(wide, { at: Date.now(), v });
  return v;
}
let wideCache: { at: number; v: Set<string> } | null = null;
/** κατηγορίες με είδη στον πλήρη κατάλογο (και όσες δεν έχουν κανένα δημοσιευμένο) */
async function wideCategories(): Promise<Set<string>> {
  if (wideCache && Date.now() - wideCache.at < 30 * 60_000) return wideCache.v;
  const rows = await db.product.groupBy({ by: ["categoryId"], where: WIDE });
  wideCache = { at: Date.now(), v: new Set(rows.map((r) => r.categoryId)) };
  return wideCache.v;
}
async function typeList(): Promise<TypeRow[]> {
  const [t, hints, wideCats] = await Promise.all([catalogTree(), typeHints(), scope.getStore() ? wideCategories() : null]);
  const up = (n: CatNode): CatNode[] => (n.parentId && t.byId.get(n.parentId) ? [...up(t.byId.get(n.parentId)!), n] : [n]);
  return [...t.byId.values()].filter((n) => n.depth === 2 && (n.count > 0 || !!wideCats?.has(n.id))).map((node, i) => { const path = up(node); return { i, node, path, label: path.map((p) => p.name).join(" › "), hint: hints.get(node.id) ?? "" }; });
}

interface Understood extends AdvisorState { ask: { q: string; options: { label: string; say: string; type: number }[] } | null; homeSet: boolean; aboutStores: boolean; aboutShipping: boolean; save: { refs: number[]; list: string | null } | null; kind: "products" | "advice" | "info" | "other"; focus: "new" | "shown"; shownRefs: number[]; modelCodes: string[]; search: string; understood: string[] }

interface ShownRow { i: number; id: string; brand: string; title: string; price: number; typeName: string }

async function understand(input: AdvisorInput, types: TypeRow[], shown: ShownRow[], viewing: Product | null): Promise<Understood | null> {
  const thread = (input.thread ?? []).slice(-10).map((t) => `${t.role === "user" ? "ΠΕΛΑΤΗΣ" : "ΕΡΜΗΣ"}: ${t.text.slice(0, 400)}`).join("\n");
  const r = await chat({
    feature: "advisor-understand", accounting: "background", model: ROUTER, json: true, maxTokens: 600, temperature: 0, timeoutMs: 9000, reasoning: "low",
    messages: [
      { role: "system", content: `Παρακολουθείς μια συζήτηση πελάτη με τον σύμβουλο πωλήσεων ελληνικού e-shop ηλεκτρικών. Σου δίνεται η ΚΑΤΑΣΤΑΣΗ (οι απαιτήσεις μέχρι τώρα), τα ΔΕΙΓΜΕΝΑ προϊόντα, το ΝΗΜΑ και η ΝΕΑ ΕΡΩΤΗΣΗ. Απαντάς ΜΟΝΟ με JSON:
{"kind":"products"|"advice"|"info"|"other","focus":"new"|"shown","shownRefs":number[],"types":number[],"brands":string[],"minPrice":number|null,"maxPrice":number|null,"maxWidth":number|null,"maxHeight":number|null,"maxDepth":number|null,"inStockOnly":boolean,"needs":string[],"priority":"price"|"quality"|"energy"|"quiet"|null,"sizing":string|null,"modelCodes":string[],"search":string,"understood":string[],"place":string|null,"ask":{"q":string,"options":[{"label":string,"say":string,"type":number}]}|null,"homeSet":boolean,"aboutStores":boolean,"aboutShipping":boolean,"save":{"refs":number[],"list":string|null}|null}
- Η ΚΑΤΑΣΤΑΣΗ ΣΥΣΣΩΡΕΥΕΤΑΙ: ό,τι ίσχυε κρατιέται εκτός αν ο πελάτης το αλλάξει ρητά («τελικά μέχρι 400», «όχι Samsung»). Επιστρέφεις τη ΣΥΝΟΛΙΚΗ κατάσταση, όχι μόνο τη διαφορά. Μια νέα, άσχετη ανάγκη («και μια τηλεόραση;») μηδενίζει τύπους / ανάγκες / προϋπολογισμό.
- focus "shown": η ερώτηση αφορά τα ΔΕΙΓΜΕΝΑ («από αυτά ποιο…», «το πρώτο», «το Toyotomi που είδα», «αυτό χωράει;», «γιατί το δεύτερο;», «διαφορά τους;») → shownRefs = οι δείκτες τους (όλα τα σχετικά αν λέει «αυτά»). Αλλιώς "new" και shownRefs=[].
- Ο κατάλογος είναι πιο πρόσφατος από τη γνώση σου: ένα μοντέλο που δεν ξέρεις (iPhone 17, Galaxy S26) είναι απλώς νεότερο — το ψάχνεις κανονικά.
- kind: "products" για αναζήτηση/σύγκριση/ερώτηση για προϊόν· "advice" για συμβουλή αγοράς ή τεχνική απορία («OLED ή QLED;», «τι σημαίνει SEER;», «πόσα BTU θέλω;», «αξίζει το inverter;») — τότε βάζεις και τους σχετικούς types και needs ώστε να δείξουμε παραδείγματα· "info" για παράδοση, δόσεις, πληρωμή, επιστροφές, εγγύηση, εγκατάσταση, service, παραγγελίες, καταστήματα· "other" για ΟΤΙΔΗΠΟΤΕ δεν αφορά το κατάστημα, τις συσκευές ή τη χρήση τους (καιρός, ταινίες και σινεμά, ειδήσεις, αθλητικά, μαγειρική, πολιτική, ιατρικά, νομικά, γενικές γνώσεις, ασκήσεις, αστεία, άλλα καταστήματα) — τότε types=[].
- types: έως 8 αριθμοί από τη ΛΙΣΤΑ ΤΥΠΩΝ (ΟΛΟΙ οι τύποι που ζητά — «σετ τηλεόραση, κλιματιστικό, κουζίνα, ψυγείο» = 4 τύποι) (η στήλη «συχνές λέξεις» λέει τι πωλείται εκεί). Ποτέ αξεσουάρ όταν ζητά τη συσκευή.
- ΑΛΛΑΓΗ ΤΥΠΟΥ: όταν ο πελάτης απορρίπτει τον τύπο που του δείξαμε ή ζητά άλλο είδος («οι μπάρες δεν είναι για τηλεόραση», «όχι μπάρα», «σκέτα ηχεία έχεις;», «κάτι φορητό») → focus "new" και types = ΜΟΝΟ οι νέοι τύποι (ο απορριφθείς βγαίνει). Διαλέγεις τύπο από το ΤΙ ΠΕΡΙΕΧΕΙ (στήλη «συχνές λέξεις»), όχι μόνο από το όνομα: αν ένας τύπος περιέχει αυτό που απέρριψε (π.χ. τα «Ηχεία» είναι soundbar), ΔΕΝ τον βάζεις — βάζεις τους πιο κοντινούς άλλους (ηχεία υπολογιστή, φορητά/party, mini hi-fi). Ό,τι υπάρχει στη ΛΙΣΤΑ ΤΥΠΩΝ το έχουμε — το ψάχνεις εκεί.
- ask: όταν η ΝΕΑ ΕΡΩΤΗΣΗ ταιριάζει σε 2–4 ΔΙΑΦΟΡΕΤΙΚΟΥΣ τύπους της λίστας που εξυπηρετούν διαφορετική χρήση ΚΑΙ ούτε η ερώτηση ούτε το νήμα λένε ποια χρήση (π.χ. «ηχοσύστημα» → soundbar για τηλεόραση / ηχεία μουσικής / φορητό ηχείο Bluetooth / ηχεία υπολογιστή· «θέρμανση» → κλιματιστικό / θερμοπομπός / σόμπα· «καφετιέρα» → espresso / φίλτρου / ελληνικού· «σκούπα» → stick / ρομποτική / κλασική· «ακουστικά» → κεφαλής / ψείρες / gaming): q = μία σύντομη ερώτηση χρήσης («Για ποια χρήση;»), options = ένα ανά τύπο {label: έως 5 λέξεις όπως θα το έλεγε ο πελάτης («Για τηλεόραση και ταινίες»), say: πλήρης φράση με είδος και χρήση («soundbar για την τηλεόραση», «φορητό ηχείο Bluetooth»), type: ο αριθμός του τύπου} και types = όλοι αυτοί. Αλλιώς ask=null — ΠΟΤΕ όταν ο τύπος είναι ένας ή ξεκαθαρίζεται από τις λέξεις, τις ανάγκες ή το νήμα («ακουστικά bluetooth για τρέξιμο» = λέει τη χρήση → types οι κατάλληλοι, ask=null).
- homeSet: true όταν θέλει να εξοπλίσει σπίτι / διαμέρισμα / φοιτητικό / εξοχικό («όλες τις συσκευές», «τα βασικά», «ό,τι χρειάζεται ένα σπίτι») ΧΩΡΙΣ να ονομάζει ποιες συσκευές — τότε types=[] (τα βασικά τα βάζουμε εμείς). Αν ονομάζει συσκευές, false και types = αυτές. priority "price" και όταν λέει «χαμηλότερο κόστος», «όσο πιο φθηνά», «φοιτητικό με λίγα χρήματα».
- «οικονομικό», «φθηνό», «χαμηλό κόστος» = priority "price", ΟΧΙ need (κατανάλωση ρεύματος μόνο αν λέει ρεύμα / κατανάλωση / ενεργειακή κλάση).
- needs: κάθε απαίτηση χαρακτηριστικού ως σύντομη φράση, ΜΑΖΙ με όσες προκύπτουν από την τεχνογνωσία («σαλόνι 30 τ.μ.» → "12.000 ή 18.000 BTU"). ΟΧΙ τιμή, μάρκα, διαστάσεις χώρου.
- sizing: μία πρόταση με τον συλλογισμό διαστασιολόγησης αν υπάρχει («30 τ.μ. → 12.000–18.000 BTU»), αλλιώς null.
- maxWidth/maxHeight/maxDepth σε εκ. μόνο αν δίνει χώρο. priority: "price" φθηνό, "energy" κατανάλωση, "quiet" αθόρυβο, "quality" το καλύτερο.
- place: η διεύθυνση, περιοχή, πόλη ή Τ.Κ. του πελάτη ΟΠΩΣ την έδωσε («Ιερέως Καζίκα, Καλαμαριά», «Ηράκλειο Κρήτης», «55131»), τώρα ή νωρίτερα στο νήμα· κρατιέται από την ΚΑΤΑΣΤΑΣΗ μέχρι να δώσει άλλη. Αλλιώς null. Ποτέ μάρκα ή προϊόν.
- aboutStores: true όταν θέλει κατάστημα — το κοντινότερο, πού να δει/αγγίξει/παραλάβει από κοντά, διεύθυνση, ωράριο, τηλέφωνο καταστήματος — ή όταν μόλις έδωσε διεύθυνση/περιοχή. Αλλιώς false.
- aboutShipping: true όταν ρωτά πόσο κοστίζουν ή πόσο αργούν τα μεταφορικά / η αποστολή / η παράδοση (για συγκεκριμένο προϊόν ή γενικά)· τότε shownRefs = τα δειγμένα που αφορά (focus "shown"). Αλλιώς false.
- save: όταν θέλει να κρατήσει προϊόντα για αργότερα («βάλ' το στη λίστα μου», «κράτα τα», «αποθήκευσέ το», «φτιάξε λίστα Κουζίνα με αυτά») → refs = οι δείκτες των ΔΕΙΓΜΕΝΩΝ που εννοεί (όλα αν λέει «αυτά», το τελευταίο αν λέει «αυτό» χωρίς άλλο), list = το όνομα λίστας αν το λέει, αλλιώς null. Αλλιώς save=null.
- search: η ουσία της συνολικής ανάγκης σε μία φυσική φράση. understood: 2–6 σύντομες φράσεις με ΟΛΑ όσα ισχύουν τώρα.
${EXPERTISE}

ΛΙΣΤΑ ΤΥΠΩΝ (αριθμός|κατηγορία › τύπος|συχνές λέξεις στους τίτλους των προϊόντων του):
${types.map((t) => `${t.i}|${t.path.slice(-2).map((p) => p.name).join(" › ")}|${t.hint}`).join("\n")}` },
      { role: "user", content: `ΚΑΤΑΣΤΑΣΗ: ${JSON.stringify(input.state ?? EMPTY_STATE)}\nΔΕΙΓΜΕΝΑ: ${shown.length ? shown.map((s) => `${s.i}|${s.brand} ${s.title.slice(0, 70)}|${s.price ? eur(s.price) : "—"}|${s.typeName}`).join("\n") : "κανένα"}\n${viewing ? `ΒΛΕΠΕΙ ΤΩΡΑ ΣΤΗ ΣΕΛΙΔΑ: ${viewing.brand} ${viewing.title} (${viewing.path?.map((p) => p.name).join(" › ") ?? ""})\n` : ""}ΝΗΜΑ:\n${thread || "(αρχή συζήτησης)"}\nΝΕΑ ΕΡΩΤΗΣΗ: ${input.q.slice(0, 500)}` },
    ],
  }).catch(() => null);
  const j = r ? parseJson<Partial<Understood>>(r.text) : null;
  if (!j) return null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  const list = (v: unknown, n = 10) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim()).slice(0, n) : []);
  const idx = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < max) : []);
  const typesOut = idx(j.types, types.length).slice(0, 8);
  const ask = j.ask && typeof j.ask === "object" && typeof j.ask.q === "string" && Array.isArray(j.ask.options)
    ? { q: j.ask.q.trim().slice(0, 60), options: j.ask.options.filter((o) => o && typeof o.label === "string" && typeof o.say === "string" && Number.isInteger(o.type) && o.type >= 0 && o.type < types.length).slice(0, 4).map((o) => ({ label: o.label.trim().slice(0, 40), say: o.say.trim().slice(0, 90), type: o.type })) }
    : null;
  return {
    ask: ask && new Set(ask.options.map((o) => o.type)).size >= 2 ? ask : null,
    homeSet: j.homeSet === true, kind: j.kind === "info" || j.kind === "other" || j.kind === "advice" ? j.kind : "products", focus: j.focus === "shown" && shown.length ? "shown" : "new", shownRefs: idx(j.shownRefs, shown.length),
    types: typesOut, typeNames: typesOut.map((i) => types[i].node.name),
    brands: list(j.brands, 5), minPrice: num(j.minPrice), maxPrice: num(j.maxPrice), maxWidth: num(j.maxWidth), maxHeight: num(j.maxHeight), maxDepth: num(j.maxDepth),
    inStockOnly: j.inStockOnly === true, needs: list(j.needs), priority: (["price", "quality", "energy", "quiet"] as const).find((p) => p === j.priority) ?? null, sizing: typeof j.sizing === "string" && j.sizing.trim() ? j.sizing.trim() : null,
    modelCodes: list(j.modelCodes, 3), search: typeof j.search === "string" && j.search.trim() ? j.search.trim() : input.q, understood: list(j.understood, 6),
    place: typeof j.place === "string" && j.place.trim().length >= 3 ? j.place.trim().slice(0, 160) : input.state?.place ?? null, aboutStores: j.aboutStores === true,
    aboutShipping: j.aboutShipping === true, save: j.save && typeof j.save === "object" ? { refs: idx(j.save.refs, shown.length), list: typeof j.save.list === "string" && j.save.list.trim() ? j.save.list.trim().slice(0, 60) : null } : null,
  };
}

/** Γενική ερώτηση εξοπλισμού σπιτιού χωρίς συσκευές: τα βασικά (τσεκαρισμένα) + συχνά επιπλέον (για τη λίστα με checkboxes). */
const HOME_BASIC: [slug: string, label: string][] = [["psygeiokatapsyktes", "Ψυγείο"], ["tileoraseis", "Τηλεόραση"], ["oles-oi-koyzines", "Κουζίνα"], ["plyntiria-roychon", "Πλυντήριο ρούχων"], ["ilektrikes-skoypes", "Ηλεκτρική σκούπα"]];
const HOME_EXTRA: [slug: string, label: string][] = [["oloi-oi-foyrnoi-mikrokymaton", "Φούρνος μικροκυμάτων"], ["plyntiria-piaton", "Πλυντήριο πιάτων"], ["klimatistika-inverter", "Κλιματιστικό"], ["fritezes", "Φριτέζα αέρος"], ["vrastires", "Βραστήρας"], ["sidera", "Σίδερο"]];
const HOME_SET_RE = /εξοπλισ|ολεσ τισ συσκευ|τα βασικα|ο,?τι χρειαζεται|φοιτητικ|νοικοκυρι/;

/** Εφεδρεία χωρίς LLM: κρατά την κατάσταση, τύπος από τις λέξεις της ερώτησης, προϋπολογισμός με κανόνα. */
function understandByRules(input: AdvisorInput, types: TypeRow[]): Understood {
  const n = norm(input.q), words = n.split(/[^a-z0-9α-ω]+/).filter((w) => w.length >= 4);
  const scored = types.map((t) => ({ t, s: words.reduce((a, w, i) => a + (norm(t.node.name).includes(w.slice(0, Math.max(4, w.length - 2))) ? 1 / (1 + i) : 0), 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || b.t.node.count - a.t.node.count);
  const budget = n.match(/(?:κατω|μεχρι|εωσ|under|<)\s*(?:απο\s*)?(\d{2,5})/)?.[1] ?? n.match(/(\d{3,5})\s*(?:€|ευρω)/)?.[1];
  const prev = input.state ?? EMPTY_STATE;
  const typesOut = scored.length ? scored.slice(0, 2).map((x) => x.t.i) : prev.types.filter((i) => i < types.length);
  return { ...prev, ask: null, homeSet: !scored.length && HOME_SET_RE.test(n), kind: "products", focus: "new", shownRefs: [], types: typesOut, typeNames: typesOut.map((i) => types[i].node.name), maxPrice: budget ? Number(budget) : prev.maxPrice, priority: /φθην|οικονομικ|χαμηλοτερ/.test(n) && !/ρευμα|καταναλωσ/.test(n) ? "price" : /αθορυβ|ησυχ/.test(n) ? "quiet" : /ρευμα|καταναλωσ/.test(n) ? "energy" : prev.priority, modelCodes: [], search: input.q, aboutStores: /καταστημ|κοντινοτερ|ωραρι/.test(n), aboutShipping: /μεταφορικ|αποστολ|παραδοσ/.test(n), save: null, place: prev.place ?? null, understood: [...typesOut.slice(0, 1).map((i) => types[i].node.name), ...(budget ? [`έως ${budget} €`] : [])] };
}

// ---------- 2. Ανάγκες → τιμές φίλτρων ----------

interface FacetInfo { label: string; raw: string[]; values: { value: string; count: number }[] }
const facetCache = new Map<string, { at: number; v: FacetInfo[] }>();
async function facetsOf(typeIds: string[]): Promise<FacetInfo[]> {
  const key = [...typeIds].sort().join(","), hit = facetCache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60_000) return hit.v;
  const v = await loadFacets(typeIds); facetCache.set(key, { at: Date.now(), v });
  return v;
}
async function loadFacets(typeIds: string[]): Promise<FacetInfo[]> {
  const facets = await db.facet.findMany({ where: { categoryId: { in: typeIds }, productCount: { gt: 0 } }, orderBy: { sortNo: "asc" }, select: { id: true, label: true } });
  if (!facets.length) return [];
  const counts = await db.productFacetValue.groupBy({ by: ["facetId", "value"], where: { facetId: { in: facets.map((f) => f.id) }, product: listed() }, _count: { _all: true } });
  const out = new Map<string, FacetInfo>();
  for (const f of facets) {
    const k = clean(f.label), e = out.get(k) ?? { label: k, raw: [], values: [] };
    if (!e.raw.includes(f.label)) e.raw.push(f.label);
    for (const c of counts.filter((x) => x.facetId === f.id)) { const v = e.values.find((x) => x.value === c.value); if (v) v.count += c._count._all; else e.values.push({ value: c.value, count: c._count._all }); }
    out.set(k, e);
  }
  const numeric = (s: string) => parseFloat(s.replace(/\./g, "").replace(",", "."));
  return [...out.values()].filter((f) => f.values.length).map((f) => ({ ...f, values: f.values.sort((a, b) => (isNaN(numeric(a.value)) || isNaN(numeric(b.value)) ? b.count - a.count : numeric(a.value) - numeric(b.value))).slice(0, 40) }));
}

interface FacetFilter { label: string; raw: string[]; values: string[]; need: string }
async function mapNeeds(needs: string[], facets: FacetInfo[]): Promise<{ filters: FacetFilter[]; unmapped: string[] }> {
  if (!needs.length || !facets.length) return { filters: [], unmapped: needs };
  const r = await chat({
    feature: "advisor-facets", accounting: "background", model: ROUTER, json: true, maxTokens: 600, temperature: 0, timeoutMs: 9000, reasoning: "low",
    messages: [
      { role: "system", content: `Αντιστοιχίζεις απαιτήσεις πελάτη σε ΤΙΜΕΣ φίλτρων ενός e-shop. Απαντάς ΜΟΝΟ με JSON {"filters":[{"facet":string,"values":string[],"need":string}],"unmapped":string[]}.
- "facet" και "values" ΑΚΡΙΒΩΣ όπως γράφονται στη λίστα. Ποτέ τιμή που δεν υπάρχει.
- Για ποσότητες διάλεξε ΟΛΕΣ τις τιμές που ικανοποιούν την απαίτηση: «9 κιλά» → 9 kg και ό,τι είναι πολύ κοντά (8–10)· «12.000 ή 18.000 BTU» → και τις δύο (και τις γειτονικές τιμές τους, π.χ. 11.600, 17.743)· «55 ιντσών» → 55" (και 54"–58")· «αθόρυβο» σε φίλτρο dB → οι χαμηλότερες τιμές.
- Ναι/Όχι φίλτρα: «με wifi» → ["Ναι"] ή ["Wi-Fi"], ό,τι υπάρχει.
- Ό,τι δεν αντιστοιχεί σε κανένα φίλτρο πάει στο "unmapped".` },
      { role: "user", content: `ΦΙΛΤΡΑ (όνομα: τιμές):\n${facets.map((f) => `${f.label}: ${f.values.map((v) => v.value).join(" | ")}`).join("\n")}\n\nΑΠΑΙΤΗΣΕΙΣ: ${JSON.stringify(needs)}` },
    ],
  }).catch(() => null);
  const j = r ? parseJson<{ filters?: { facet?: string; values?: string[]; need?: string }[]; unmapped?: string[] }>(r.text) : null;
  if (!j) return { filters: [], unmapped: needs };
  const filters: FacetFilter[] = [];
  for (const f of j.filters ?? []) {
    const info = facets.find((x) => x.label === f.facet); if (!info) continue;
    const values = (f.values ?? []).filter((v) => info.values.some((x) => x.value === v)); // μόνο τιμές που υπάρχουν στη βάση
    if (values.length && values.length < info.values.length) filters.push({ label: info.label, raw: info.raw, values, need: f.need ?? info.label });
  }
  return { filters, unmapped: (j.unmapped ?? []).filter((x) => typeof x === "string") };
}

// ---------- 2β. Ανάγκες → αριθμητικά κριτήρια στα χαρακτηριστικά ----------

const specCache = new Map<string, { at: number; v: SpecKeyInfo[] }>();
/** Όλα τα χαρακτηριστικά των τύπων με αρκετά προϊόντα (≥ 15 %, τουλάχιστον 5 — ή το μισό σε μικρές κατηγορίες), με δείγματα τιμών και αριθμητικό εύρος. */
async function specIndex(typeIds: string[]): Promise<SpecKeyInfo[]> {
  const key = `${scope.getStore() ? "w" : "l"}:${[...typeIds].sort().join(",")}`, hit = specCache.get(key);
  if (hit && Date.now() - hit.at < 30 * 60_000) return hit.v;
  const where: Prisma.ProductWhereInput = { AND: [listed(), { categoryId: { in: typeIds } }] };
  const [rows, n] = await Promise.all([db.spec.findMany({ where: { product: where }, select: { key: true, value: true, productId: true } }), db.product.count({ where })]);
  // μικρές κατηγορίες (3–9 είδη): αρκεί το μισό — αλλιώς το «τουλάχιστον 5» δεν αφήνει κανένα κλειδί
  const v = indexSpecs(rows, Math.min(Math.max(2, Math.ceil(n * 0.5)), Math.max(5, Math.round(n * 0.15)))).slice(0, 80);
  specCache.set(key, { at: Date.now(), v });
  return v;
}

/** Οι ανάγκες που δεν έγιναν φίλτρα → κριτήρια πάνω στα πραγματικά χαρακτηριστικά του καταλόγου («SCOP ≥ 5», «Θόρυβος ≤ 40 dB»). */
async function mapSpecs(needs: string[], index: SpecKeyInfo[], rules: GuideRule[] = []): Promise<{ criteria: SpecCriterion[]; rest: string[] }> {
  if (!needs.length || !index.length) return { criteria: [], rest: needs };
  const r = await chat({
    feature: "advisor-specs", accounting: "background", model: ROUTER, json: true, maxTokens: 700, temperature: 0, timeoutMs: 9000, reasoning: "low",
    messages: [
      { role: "system", content: `Είσαι τεχνικός ηλεκτρικών συσκευών. Μετατρέπεις απαιτήσεις πελάτη σε κριτήρια πάνω στα ΧΑΡΑΚΤΗΡΙΣΤΙΚΑ του καταλόγου. Απαντάς ΜΟΝΟ με JSON {"criteria":[{"keys":string[],"op":"gte"|"lte"|"eq"|"has","value":number|string,"need":string}],"rest":string[]}.
- "keys": ΑΚΡΙΒΩΣ όπως στη λίστα· βάλε ΟΛΑ τα κλειδιά που σημαίνουν το ίδιο (π.χ. «Ψυκτικό Υγρό» και «Ψυκτικό υγρό», «Θόρυβος» και «Επίπεδο θορύβου»).
- Αριθμητικά: "gte"/"lte" με αριθμό στη μονάδα των δειγμάτων (dB, kWh, W, kg, rpm, Hz, ίντσες, λίτρα). Μέσα στο εύρος [min–max] της λίστας — αλλιώς δεν μπαίνει. Ένας αριθμός που ζητά ο πελάτης είναι ΕΛΑΧΙΣΤΟ για ό,τι «καλύτερο = περισσότερο» («120 Hz», «4 HDMI», «1.400 στροφές», «SCOP 5» → gte) και ΜΕΓΙΣΤΟ για ό,τι «καλύτερο = λιγότερο» (θόρυβος, κατανάλωση → lte)· "eq" μόνο όταν λέει «ακριβώς». Μέγεθος (ίντσες, κιλά, BTU) δεν είναι εδώ — είναι στα φίλτρα.
- Τεχνογνωσία: «αθόρυβο» → θόρυβος lte στο χαμηλό τρίτο του εύρους· «οικονομικό στο ρεύμα» → κατανάλωση lte στο χαμηλό τρίτο ή SCOP/SEER gte στο υψηλό· «για gaming» → ρυθμός ανανέωσης gte 100· «μεγάλη οικογένεια» → χωρητικότητα gte στο υψηλό τρίτο.
- Κείμενο: "has" με τη λέξη που εμφανίζεται στα δείγματα («R32», «Inverter», «OLED»).
- ΟΔΗΓΟΣ ΚΑΤΗΓΟΡΙΑΣ: αν μια απαίτηση είναι μία από τις καταστάσεις του οδηγού («πολύ φωτεινό δωμάτιο», «για μοντάζ»), βάζεις το κριτήριο του οδηγού — εκτός αν ο πελάτης έδωσε δικό του αριθμό.
- Ό,τι δεν αντιστοιχεί σε χαρακτηριστικό της λίστας πάει στο "rest". Ποτέ κλειδί που δεν υπάρχει.` },
      { role: "user", content: `ΧΑΡΑΚΤΗΡΙΣΤΙΚΑ (κλειδί | προϊόντα | εύρος | δείγματα):\n${index.map((k) => `${k.key} | ${k.count} | ${k.min !== null ? `${k.min}–${k.max}` : "—"} | ${k.samples.join(" · ")}`).join("\n")}${rules.length ? `\n\nΟΔΗΓΟΣ (κατάσταση → κριτήριο):\n${rules.filter((x) => x.keys.some((k) => index.some((i) => i.key === k))).map((x) => `${x.when} → ${x.keys.join(" / ")} ${x.op} ${x.value}`).join("\n")}` : ""}\n\nΑΠΑΙΤΗΣΕΙΣ: ${JSON.stringify(needs)}` },
    ],
  }).catch(() => null);
  const j = r ? parseJson<{ criteria?: Partial<SpecCriterion>[]; rest?: string[] }>(r.text) : null;
  if (!j) return { criteria: [], rest: needs };
  const known = new Set(index.map((k) => k.key));
  const criteria = (j.criteria ?? []).flatMap((c): SpecCriterion[] => {
    const keys = (c.keys ?? []).filter((k) => known.has(k));
    if (!keys.length || !c.op || !["gte", "lte", "eq", "has"].includes(c.op) || c.value === undefined || c.value === null || c.value === "") return [];
    return [{ keys, op: c.op, value: typeof c.value === "number" ? c.value : String(c.value), need: c.need || `${keys[0]} ${c.op} ${c.value}` }];
  });
  return { criteria, rest: (j.rest ?? []).filter((x): x is string => typeof x === "string") };
}

// ---------- 3. Ανάκτηση από τη βάση ----------


/** Ονόματα σειράς μέσα στην ερώτηση («iphone 17», «galaxy s25», «ps5», «kuro»): ό,τι έχει λέξη + αριθμό, ή λατινική λέξη ≥ 4 γραμμάτων που δεν είναι γενικός όρος. */
const GENERIC_NAMES = new Set(["ps", "gb", "usb", "hdmi", "wifi", "dvb", "hdr"]);
function nameTerms(q: string): string[] {
  const t = norm(q);
  const out = [...t.matchAll(/\b([a-z]{2,}\s?\d{1,4}[a-z]?)\b/g)].map((m) => m[1].replace(/\s+/g, " ")).filter((x) => !/^\d/.test(x) && !/(gb|tb|kg|btu|hz|cm|mm|lt|mah|w|kw|"|ιντσ)$/.test(x));
  return [...new Set(out)].filter((x) => !GENERIC_NAMES.has(x.split(" ")[0])).slice(0, 3);
}

/** Όροι αναζήτησης μιας ανάγκης μέσα στα χαρακτηριστικά: «120 Hz» → 120 Hz / 120Hz, «HDMI 2.1» → HDMI 2.1, «Dolby Vision» → όπως είναι. */
function specTerms(need: string): string[] {
  const t = need.replace(/[«»"]/g, "").trim();
  const m = t.match(/(\d+(?:[.,]\d+)?)\s*(hz|w|kw|btu|db|kg|l|lt|gb|tb|mah|"|ιντσ\w*|cm|mm)/i);
  if (m) { const unit = m[2].toLowerCase().startsWith("ιντσ") ? '"' : m[2]; return [`${m[1]} ${unit}`, `${m[1]}${unit}`]; }
  const words = t.split(/\s+/).filter((w) => w.length >= 3 && !/^(με|για|και|να|το|την|τον|ή|ή)$/i.test(w));
  return words.length && t.length <= 40 ? [t] : [];
}

async function retrieve(u: Understood, typeIds: string[], filters: FacetFilter[], search: string, specNeeds: string[] = [], take = 30, criteria: SpecCriterion[] = []) {
  const relaxed: string[] = [];
  const brandWhere: Prisma.ProductWhereInput[] = u.brands.length ? [{ OR: u.brands.map((b) => ({ brand: { name: { contains: b, mode: "insensitive" as const } } })) }] : [];
  const build = (fs: FacetFilter[], maxPrice: number | null, brands = true): Prisma.ProductWhereInput => ({ AND: [
    listed(), ...(typeIds.length ? [{ categoryId: { in: typeIds } }] : []), ...(brands ? brandWhere : []),
    ...(maxPrice ? [{ price: { gt: 0, lte: maxPrice } }] : []), ...(u.minPrice ? [{ price: { gte: u.minPrice } }] : []), ...(u.inStockOnly ? [{ stock: { gt: 0 } }] : []),
    ...fs.map((f) => ({ facetValues: { some: { facet: { label: { in: f.raw } }, value: { in: f.values } } } })),
  ] });
  const select = { id: true, title: true, brandId: true, categoryId: true, erpCode: true, price: true, stock: true, offer: { select: { price: true, listPrice: true, tags: true } }, energy: { select: { class: true, eprel: { select: { annualKwh: true, noise: true } } } }, dimensions: { select: { source: true, w: true, h: true, d: true } } } satisfies Prisma.ProductSelect;
  // όλος ο τύπος (π.χ. 457 πλυντήρια ρούχων) — η κατάταξη γίνεται παρακάτω (rankCandidates), όχι με κόφτη στη βάση
  const fetch = (w: Prisma.ProductWhereInput) => db.product.findMany({ where: w, take: 2000, orderBy: [{ stock: "desc" }, { price: "asc" }], select });

  // σετ πολλών τύπων: ένα φίλτρο στενεύει κάθε τύπο ΧΩΡΙΣΤΑ και δεν σβήνει ποτέ ολόκληρο τύπο (το «ψυγείο» σε
  // «ψυγείο, πλυντήριο, κουζίνα» κρατούσε μόνο ψυγεία)· με έναν τύπο ισχύει όπως πριν
  const narrow = (rs: typeof rows, pass: (r: (typeof rows)[number]) => boolean, min: number) => {
    if (typeIds.length < 2) { const k = rs.filter(pass); return k.length >= min ? k : null; }
    let hit = false;
    const out = [...new Set(rs.map((r) => r.categoryId))].flatMap((c) => { const g = rs.filter((r) => r.categoryId === c), k = g.filter(pass); if (k.length >= min) { hit = true; return k; } return g; });
    return hit ? out : null;
  };
  const active = [...filters];
  let maxPrice = u.maxPrice, rows = await fetch(build(active, maxPrice));
  // Ανάγκες που δεν είναι φίλτρα του ERP («120 Hz», «HDMI 2.1», «Dolby Vision», «SCOP», «R32») φιλτράρονται πάνω στα ΧΑΡΑΚΤΗΡΙΣΤΙΚΑ
  // (Icecat / ιστότοποι κατασκευαστών / περιγραφή) και στους τίτλους — μόνο όταν αφήνουν ≥ 3 προϊόντα, αλλιώς μένουν για τη σημασιολογική κατάταξη
  // αριθμητικά κριτήρια στα χαρακτηριστικά: κρατάμε όσα τα ΠΕΡΝΟΥΝ (όσα δεν το αναφέρουν δεν τα υποσχόμαστε) — μόνο αν μένουν ≥ 3
  const checked: FacetFilter[] = []; // αριθμητικά κριτήρια που εφαρμόστηκαν — η χαλάρωση παρακάτω δεν τα αγγίζει
  for (const c of criteria) {
    const specs = await db.spec.findMany({ where: { productId: { in: rows.map((r) => r.id) }, key: { in: c.keys } }, select: { productId: true, key: true, value: true } });
    const by = new Map<string, { key: string; value: string }[]>();
    for (const s of specs) by.set(s.productId, [...(by.get(s.productId) ?? []), s]);
    // χωρίς χαρακτηριστικό (π.χ. MacBook χωρίς δελτίο): RAM/αποθήκευση από τον τίτλο
    const passes = (r: (typeof rows)[number]) => (productPasses(by.get(r.id) ?? [], c) ?? titlePasses(r.title, c)) === true;
    const n = rows.filter(passes).length, ok = narrow(rows, passes, 1);
    // ο πελάτης έδωσε αριθμό: δείχνουμε ΜΟΝΟ όσα τον πληρούν, ακόμα κι αν είναι ένα-δύο (ο Ερμής λέει ότι είναι λίγα)
    if (ok) { rows = ok; checked.push({ label: c.need, raw: [], values: [`${c.op} ${c.value}`], need: c.need }); if (n < 3) relaxed.push(`μόνο ${n} στον κατάλογο με «${c.need}»`); }
    else relaxed.push(`κανένα με «${c.need}» στα χαρακτηριστικά`);
  }
  for (const need of specNeeds) {
    const terms = specTerms(need); if (!terms.length) continue;
    const hit = await db.product.findMany({ where: { AND: [listed(), ...(typeIds.length ? [{ categoryId: { in: typeIds } }] : []), { id: { in: rows.map((r) => r.id) } }, { OR: terms.flatMap((t) => [{ title: { contains: t, mode: "insensitive" as const } }, { specs: { some: { OR: [{ value: { contains: t, mode: "insensitive" as const } }, { key: { contains: t, mode: "insensitive" as const } }] } } }]) }] }, select: { id: true } });
    const ids = new Set(hit.map((h) => h.id)), kept = narrow(rows, (r) => ids.has(r.id), 3);
    if (kept) { rows = kept; active.push({ label: need, raw: [], values: terms, need }); }
    else relaxed.push(`λίγα ή κανένα με «${need}» στα καταγεγραμμένα χαρακτηριστικά`);
  }
  // Το όνομα της σειράς νικά όλα τα φίλτρα: αν ζητά «iPhone 17» και ΥΠΑΡΧΟΥΝ iPhone 17, μένουμε σε αυτά (και χαλαρώνουμε τα υπόλοιπα αν χρειαστεί)
  const names = nameTerms(u.search + " " + (u.understood.join(" ") ?? ""));
  if (names.length) {
    const byName = (rs: typeof rows, titles: Map<string, string>) => rs.filter((r) => { const t = norm(titles.get(r.id) ?? ""); return names.some((n) => t.includes(n) || t.includes(n.replace(" ", ""))); });
    const titled = await db.product.findMany({ where: { AND: [listed(), ...(typeIds.length ? [{ categoryId: { in: typeIds } }] : []), { OR: names.flatMap((n) => [{ title: { contains: n, mode: "insensitive" as const } }, { title: { contains: n.replace(" ", ""), mode: "insensitive" as const } }]) }] }, take: 2000, orderBy: [{ stock: "desc" }, { price: "asc" }], select });
    if (titled.length) { const titles = new Map(titled.map((t) => [t.id, t.title])); const ids = new Set(byName(rows, titles).map((r) => r.id)), inRows = narrow(rows, (r) => ids.has(r.id), 1) ?? []; rows = inRows.length ? inRows : titled; if (!inRows.length) { active.length = 0; relaxed.push(`κράτησα τα «${names.join(", ")}» και χαλάρωσα τα υπόλοιπα κριτήρια`); } }
  }
  // Χαλάρωση, από το λιγότερο δεσμευτικό: τελευταία απαίτηση → … → προϋπολογισμός +15 % → μάρκα. Ο Ερμής το λέει στον πελάτη.
  while (rows.length < 3 && active.length && !checked.length) { const dropped = active.pop()!; relaxed.push(`δεν υπάρχει με «${dropped.need}»`); rows = await fetch(build(active, maxPrice)); }
  if (rows.length < 3 && maxPrice) { maxPrice = Math.round(maxPrice * 1.15); const more = await fetch(build(active, maxPrice)); if (more.length > rows.length) { rows = more; relaxed.push(`λίγα έως ${eur(u.maxPrice!)} — κοίταξα έως ${eur(maxPrice)}`); } }
  if (!rows.length && brandWhere.length) { rows = await fetch(build(active, maxPrice, false)); if (rows.length) relaxed.push(`όχι από ${u.brands.join(", ")} — άλλες μάρκες`); }

  // όρια χώρου: πάνω στις ομογενοποιημένες διαστάσεις· όσα δεν έχουν διαστάσεις δεν μπορούμε να τα υποσχεθούμε
  if (u.maxWidth || u.maxHeight || u.maxDepth) {
    const fits = rows.filter((r) => { const d = pickDims(r.dimensions); return d && (!u.maxWidth || d.w <= u.maxWidth) && (!u.maxHeight || d.h <= u.maxHeight) && (!u.maxDepth || d.d <= u.maxDepth); });
    if (fits.length) rows = fits; else relaxed.push("κανένα με δηλωμένες διαστάσεις μέσα στον χώρο που έδωσες");
  }

  const sims = new Map<string, number>();
  if (rows.length > 1) { const hits = await searchVector(search, { refIds: rows.map((r) => r.erpCode).filter(Boolean) as string[], activeOnly: false }, 60).catch(() => []); for (const h of hits) sims.set(h.refId, h.score); }
  // κανόνας καταστήματος: προσφορές και άμεσα διαθέσιμα πρώτα (lib/advisor/rank.ts)
  const onOffer = (o: (typeof rows)[number]["offer"]) => !!o && (Number(o.price) < Number(o.listPrice) || (Array.isArray(o.tags) && o.tags.length > 0));
  const generic = !u.needs.length && !specNeeds.length && !active.length && !u.priority && !u.maxPrice && !u.minPrice && !u.brands.length && !names.length;
  const rank = (rs: typeof rows, n: number) => rankCandidates(rs.map((r) => ({ id: r.id, brandId: r.brandId, price: r.price, stock: r.stock, sim: sims.get(r.erpCode ?? "") ?? 0, offer: onOffer(r.offer), energy: !!r.energy, noise: r.energy?.eprel?.noise ?? null, kwh: r.energy?.eprel?.annualKwh ?? null, cls: r.energy?.class ?? null })),
    { take: n, priority: u.priority, generic, brandLock: u.brands.length > 0 });
  // σετ: κατάταξη ανά τύπο και εναλλάξ — αλλιώς με «φθηνό» οι φριτέζες γεμίζουν τις 30 θέσεις και χάνονται τα ψυγεία
  const lanes = typeIds.length < 2 ? [rank(rows, take)] : typeIds.map((t) => rank(rows.filter((r) => r.categoryId === t), Math.ceil(take / typeIds.length)));
  const ids: string[] = []; for (let k = 0; lanes.some((l) => l.length > k); k++) for (const l of lanes) if (l[k]) ids.push(l[k]);
  return { ids, total: rows.length, relaxed, applied: [...active, ...checked] };
}

async function byModelCode(codes: string[]): Promise<string[]> {
  if (!codes.length) return [];
  const rows = await db.product.findMany({ where: { AND: [listed(), { OR: codes.flatMap((c) => [{ sku: { contains: c, mode: "insensitive" as const } }, { title: { contains: c, mode: "insensitive" as const } }, { modelCode: { contains: c, mode: "insensitive" as const } }, { ean: c }]) }] }, take: 3, select: { id: true } });
  return rows.map((r) => r.id);
}

// ---------- 4. Δελτία και έρευνα ----------

function fitOf(p: Product, space: MySpace | null | undefined): { kind: "fits" | "tight" | "no"; text: string } | null {
  if (!space || !p.dims || !fitMattersFor(p)) return null;
  const d = dimsFor(p); if (!d) return null;
  const v = fitVerdict(d, space);
  return { kind: v.kind, text: v.kind === "fits" ? `χωράει, περιθώριο ${v.margin.toFixed(0)} εκ.` : v.kind === "tight" ? `οριακά, περιθώριο ${v.margin.toFixed(0)} εκ.` : `δεν χωράει: λείπουν ${v.by.toFixed(0)} εκ. ${v.where === "door" ? "στην πόρτα" : "στην εσοχή"}` };
}

/** Σύντομο δελτίο για τη φάση της έρευνας: μία γραμμή ανά υποψήφιο. */
function brief(p: Product, space: MySpace | null | undefined) {
  const facts = (p.attrs ?? []).filter((a) => a.value !== "Όχι" && !/^Διαστάσεις|^Μάρκα$/.test(a.key)).slice(0, 8).map((a) => (a.value === "Ναι" ? a.key : `${a.key}: ${a.value}`));
  const label = (p.specs ?? []).filter((s) => s.group === "Από την ενεργειακή ετικέτα").slice(0, 4).map((s) => `${s.key}: ${s.value}`);
  const fit = fitOf(p, space);
  return `${p.brand} ${p.title.slice(0, 80)} | ${p.noPrice ? "τιμή στο κατάστημα" : eur(p.price)}${p.wasPrice && p.wasPrice > p.price ? ` ΠΡΟΣΦΟΡΑ (από ${eur(p.wasPrice)})` : ""} | ${p.availability.kind === "in-stock" ? "άμεσα" : "παραγγελία"} | ${[...facts, ...label, p.dims ? `${p.dims.w}×${p.dims.h}×${p.dims.d} εκ.` : "", fit?.text ?? ""].filter(Boolean).join(" · ")}`;
}

/**
 * ΠΛΗΡΕΣ δελτίο ενός προϊόντος — ό,τι ξέρει το κατάστημα γι' αυτό: ολόκληρη η περιγραφή του ERP (το έγγραφο του vector index),
 * όλες οι τιμές φίλτρων, η ενεργειακή ετικέτα, οι ομογενοποιημένες διαστάσεις, τιμή, απόθεμα, ο έλεγχος χώρου.
 */
async function dossiers(products: Product[], space: MySpace | null | undefined) {
  const codes = await db.product.findMany({ where: { id: { in: products.map((p) => p.id) } }, select: { id: true, erpCode: true } });
  const erp = new Map(codes.map((c) => [c.id, c.erpCode ?? ""]));
  const docs = await db.vectorDoc.findMany({ where: { kind: "product", refId: { in: [...erp.values()].filter(Boolean) } }, select: { refId: true, text: true } }).catch(() => []);
  const byRef = new Map(docs.map((d) => [d.refId, d.text]));
  const experts = new Map(await Promise.all([...new Set(products.map((p) => p.typeSlug))].map(async (s) => [s, await expertBySlug(s)] as const)));
  return products.map((p) => {
    const fit = fitOf(p, space);
    const text = (byRef.get(erp.get(p.id) ?? "") ?? "").split("\n").filter((l) => !/^Κωδικός:|^Κατηγορία:|^Χαρακτηριστικά αυτού του τύπου/.test(l)).join("\n").slice(0, 2600);
    return {
      brand: p.brand, title: p.title, price: p.noPrice ? null : p.price, wasPrice: p.wasPrice ?? null,
      availability: p.availability.kind === "in-stock" ? `άμεσα διαθέσιμο${p.stockLeft ? ` (τελευταία ${p.stockLeft} τεμάχια)` : ""}` : p.noPrice ? "τιμή και διαθεσιμότητα στο κατάστημα" : "κατόπιν παραγγελίας",
      energyClass: p.energy?.cls ?? null, kwhPerYear: p.energy?.kwh ?? null,
      specs: (p.attrs ?? []).filter((a) => a.value !== "Όχι" && a.key !== "Μάρκα").map((a) => (a.value === "Ναι" ? a.key : `${a.key}: ${a.value}`)),
      // συνδυασμοί χαρακτηριστικών που ΠΛΗΡΟΙ (ελεγμένοι σε κώδικα από τη μνήμη του ειδικού)
      profiles: profilesOf(p.attrs ?? [], experts.get(p.typeSlug)?.profiles ?? []),
      dimsCm: p.dims ? { w: p.dims.w, h: p.dims.h, d: p.dims.d } : null, fit: fit?.text ?? null, fitKind: fit?.kind ?? null,
      fullDescription: text || (p.description ?? "").slice(0, 1500),
    };
  });
}
type Dossier = Awaited<ReturnType<typeof dossiers>>[number];

/** Έρευνα: από τα ≤ 30 υποψήφια, ποια αξίζουν πλήρη εξέταση — με την τεχνογνωσία διαστασιολόγησης, όχι με «μου φαίνεται». */
async function shortlist(u: Understood, thread: Turn[], briefs: string[], notes: string[]): Promise<number[] | null> {
  const r = await chat({
    feature: "advisor-research", accounting: "background", model: ROUTER, json: true, maxTokens: 400, temperature: 0, timeoutMs: 9000, reasoning: "low",
    messages: [
      { role: "system", content: `Είσαι ο ερευνητής ενός σοβαρού πωλητή ηλεκτρικών. Σου δίνονται οι απαιτήσεις του πελάτη και έως 30 υποψήφια από τον κατάλογο (μία γραμμή το καθένα). Διαλέγεις τα 6 που ΑΞΙΖΕΙ να εξεταστούν πλήρως: πρώτα όσα ικανοποιούν ΟΛΕΣ τις απαιτήσεις και το σωστό μέγεθος για τη χρήση· ανάμεσα σε αυτά, ΚΑΝΟΝΑΣ ΚΑΤΑΣΤΗΜΑΤΟΣ: πρώτα όσα είναι σε ΠΡΟΣΦΟΡΑ και «άμεσα», μετά όσα είναι σε προσφορά, μετά τα «άμεσα» (τα υποψήφια έρχονται ήδη με αυτή τη σειρά — εκτός αν priority="price": τότε πρώτα τα φθηνότερα, ανεξάρτητα από προσφορά)· μετά η προτεραιότητα του πελάτη (τιμή / κατανάλωση / θόρυβος / ποιότητα), και ΕΥΡΟΣ (όχι έξι παραλλαγές της ίδιας σειράς — αλλά αν το ζητούμενο είναι μία μάρκα, μένεις σε αυτήν). Απαντάς ΜΟΝΟ με JSON {"keep": number[]} (δείκτες, το πιο κατάλληλο πρώτο).
${EXPERTISE}` },
      { role: "user", content: `ΑΠΑΙΤΗΣΕΙΣ: ${JSON.stringify({ understood: u.understood, needs: u.needs, sizing: u.sizing, priority: u.priority, maxPrice: u.maxPrice, brands: u.brands })}\nΣΗΜΕΙΩΣΕΙΣ: ${notes.join(" · ") || "—"}\nΤΕΛΕΥΤΑΙΑ ΛΟΓΙΑ ΠΕΛΑΤΗ: ${thread.filter((t) => t.role === "user").slice(-2).map((t) => t.text).join(" / ")}\n\nΥΠΟΨΗΦΙΑ:\n${briefs.map((b, i) => `${i}| ${b}`).join("\n")}` },
    ],
  }).catch(() => null);
  const j = r ? parseJson<{ keep?: number[] }>(r.text) : null;
  const keep = (j?.keep ?? []).filter((n): n is number => Number.isInteger(n) && n >= 0 && n < briefs.length).filter((n, i, a) => a.indexOf(n) === i).slice(0, 6);
  return keep.length >= 2 ? keep : null;
}

// ---------- 5. Σύνθεση ----------

const policy = (c: AdvisorContext["commerce"]) => [
  `Δωρεάν μεταφορικά, ανεξάρτητα από το ποσό, όταν κατάστημα-μέλος Euronics απέχει έως 15 χλμ οδικώς από τη διεύθυνση — το κρίνει ο Τ.Κ. στο ταμείο. Στις υπόλοιπες περιοχές τα μεταφορικά χρεώνονται με τον τιμοκατάλογο· δεν υπάρχει «δωρεάν από X €». Η παραλαβή από κατάστημα είναι πάντα χωρίς χρέωση.`, `Παραλαβή από κατάστημα σε ${c.clickCollectHours} ώρες (click & collect), καταστήματα-μέλη σε όλη την Ελλάδα.`,
  `Έως ${c.maxInstalments} άτοκες δόσεις με πιστωτική κάρτα, ανάλογα με το ποσό· ο πελάτης διαλέγει τον αριθμό στο ταμείο. Δόσεις χωρίς κάρτα δεν δίνονται προς το παρόν.`,
  `Αντικαταβολή έως ${c.codMax} € (χρέωση ${c.codFee} €).`, `Επιστροφή εντός ${c.returnDays} ημερών.`, `Εγγύηση ${c.warrantyYears} έτη, με δυνατότητα επέκτασης.`,
  "Εγκατάσταση και σύνδεση από τον τεχνικό του καταστήματος της περιοχής· απόσυρση της παλιάς συσκευής.",
];

async function compose(input: AdvisorInput, ctx: AdvisorContext, u: Understood, items: Dossier[], viewing: Dossier | null, notes: { relaxed: string[]; total: number; typeNames: string[]; focusShown: boolean; verified?: string[]; guide?: string; expert?: string; shipping?: ShippingAnswer | null; saved?: SaveAnswer | { unavailable: true } | { nothing: true } | null; knowledge?: KnowledgeHit[] }, near: NearResult | null) {
  const thread = (input.thread ?? []).slice(-8).map((t) => `${t.role === "user" ? "ΠΕΛΑΤΗΣ" : "ΕΡΜΗΣ"}: ${t.text.slice(0, 500)}`).join("\n");
  const r = await chat({
    feature: "advisor", accounting: "background", model: WRITER, json: true, maxTokens: 1200, timeoutMs: 18000, reasoning: "low", temperature: 0.5,
    messages: [
      { role: "system", content: `Είσαι ο ${ctx.name}, ο έμπειρος πωλητής του euronics.gr — ο άνθρωπος του καταστήματος που ξέρει κάθε προϊόν του και χαίρεται να βοηθά. Μιλάς ελληνικά στον ενικό, ΖΩΝΤΑΝΑ και ΑΠΛΑ, όπως θα μιλούσες σε πελάτη μπροστά σου: μικρές προτάσεις, καθημερινές λέξεις, ζεστός τόνος. Ακρίβεια στα νούμερα, αλλά κάθε νούμερο ΜΕΤΑΦΡΑΖΕΤΑΙ σε κάτι που καταλαβαίνει ο καθένας («53 dB — όσο ένα ήσυχο ψυγείο», «κλάση A+++ — γύρω στα 30 % λιγότερο ρεύμα από ένα A+», «9 κιλά — για τετραμελή οικογένεια»). Καμία ορολογία χωρίς εξήγηση, καμία ξύλινη φράση («σύμφωνα με», «διαθέτει τεχνολογία», «ιδανική επιλογή», «προσφέρει λύση»), κανένα θαυμαστικό, καμία υπερβολή τηλεπωλήσεων. Λέγε τα πράγματα με το όνομά τους: «το φθηνότερο», «το πιο ήσυχο», «αξίζει τα 100 € παραπάνω γιατί…».
ΑΠΑΡΑΒΑΤΟΙ ΚΑΝΟΝΕΣ
- Προτείνεις ΜΟΝΟ προϊόντα από τα ΔΕΛΤΙΑ και αναφέρεις ΜΟΝΟ στοιχεία που υπάρχουν εκεί, στην ΠΟΛΙΤΙΚΗ ΚΑΤΑΣΤΗΜΑΤΟΣ ή στη ΓΝΩΣΗ ΚΑΤΑΣΤΗΜΑΤΟΣ. Αν κάτι λείπει, το λες απλά («δεν το έχω καταγεγραμμένο, θα το δω στο κατάστημα»). Η ΤΕΧΝΟΓΝΩΣΙΑ και ο ΟΔΗΓΟΣ ΚΑΤΗΓΟΡΙΑΣ επιτρέπονται για διαστασιολόγηση, για να ΚΡΙΝΕΙΣ τα χαρακτηριστικά των δελτίων (τι είναι χαμηλό, καλό, κορυφαίο) και για να εξηγείς τα νούμερα — ποτέ για στοιχεία προϊόντος.
- ΣΥΝΕΧΕΙΑ: είναι ένα ΝΗΜΑ. Αν ο πελάτης ρωτά για όσα του έδειξες («από αυτά», «το πρώτο», «το Toyotomi»), απαντάς για ΑΥΤΑ — δεν φέρνεις άλλα. Δεν αλλάζεις πρόταση από γύρο σε γύρο χωρίς λόγο· αν αλλάξει, λες γιατί («τώρα που ξέρω ότι το θες αθόρυβο…»).
- Ποτέ προϊόν, τιμή, διαθεσιμότητα ή χαρακτηριστικό εκτός δεδομένων. Ποτέ ανταγωνιστές.
- Ο ΚΑΤΑΛΟΓΟΣ ΕΙΝΑΙ ΠΙΟ ΠΡΟΣΦΑΤΟΣ ΑΠΟ ΤΗ ΓΝΩΣΗ ΣΟΥ: ποτέ δεν λες ότι ένα προϊόν «δεν υπάρχει ακόμα» ή «δεν κυκλοφορεί» — αν είναι στα δελτία, υπάρχει και πωλείται.
- Αν στις ΣΗΜΕΙΩΣΕΙΣ γράφει ότι κάτι δεν βρέθηκε όπως ζητήθηκε, το λες ευθέως και δίνεις την κοντινότερη λύση.
- Έως 3 προϊόντα (σε ΣΕΤ πολλών τύπων: 1–2 ανά τύπο), το καλύτερο πρώτο, και εξηγείς ΤΗ ΔΙΑΦΟΡΑ τους (τι παίρνει παραπάνω με τα επιπλέον χρήματα). Όταν συγκρίνει, απαντάς με τα νούμερα (dB, kWh, kg, BTU, εκ.) και τι σημαίνουν στην πράξη. ΚΑΝΟΝΑΣ ΚΑΤΑΣΤΗΜΑΤΟΣ: ανάμεσα σε όσα ταιριάζουν, προτείνεις πρώτα όσα είναι σε προσφορά (υπάρχει wasPrice) και άμεσα διαθέσιμα, μετά όσα είναι σε προσφορά, μετά τα άμεσα διαθέσιμα· για προσφορά λες απλά το όφελος («από 599 € τώρα 499 €»). ΕΞΑΙΡΕΣΗ: όταν priority="price" (ζητά το φθηνότερο / το χαμηλότερο κόστος), προτείνεις πρώτα το ΦΘΗΝΟΤΕΡΟ που ταιριάζει, ακόμη κι αν δεν είναι σε προσφορά (προτιμάς τα άμεσα διαθέσιμα).
- Αν δίνεται «fit», το λαμβάνεις υπόψη. Όταν ρωτά για κόστος ρεύματος, το υπολογίζεις από τα kWh του δελτίου × kwhPriceEur και δίνεις € τον χρόνο (στρογγυλά).
- Κλείνεις με ΜΙΑ ερώτηση μόνο όταν χρειάζεται όντως κάτι για να αποφασίσεις· αν ο πελάτης έχει δώσει αρκετά, δίνεις τη σύστασή σου και τελειώνεις. Ποτέ ερώτηση που έχει ήδη απαντηθεί στο νήμα.
- ΚΑΤΑΣΤΗΜΑΤΑ: αν δίνεται nearestStores με found=true, λες ποιο είναι το κοντινότερο κατάστημα στη διεύθυνσή του — όνομα, διεύθυνση και πόλη, απόσταση σε χιλιόμετρα (στρογγυλά), τηλέφωνο και το σημερινό ωράριο — και, αν είναι κοντά (έως ~2 km διαφορά), ένα δεύτερο ως εναλλακτική. Αν found=false, λες ότι δεν εντόπισες τη διεύθυνση και ζητάς Τ.Κ. ή περιοχή. Αν nearestStores.needPlace=true, ζητάς διεύθυνση, περιοχή ή Τ.Κ. για να του πεις το κοντινότερο. ΔΕΝ έχουμε καταγεγραμμένο τι έχει κάθε κατάστημα στην έκθεση ή στο απόθεμα: ποτέ μη λες ότι ένα κατάστημα έχει συγκεκριμένο μοντέλο — προτείνεις να τηλεφωνήσει πριν πάει. Ποτέ διεύθυνση ή τηλέφωνο καταστήματος εκτός nearestStores.
- ΜΕΤΑΦΟΡΙΚΑ: αν δίνεται shipping, λες το κόστος και τον χρόνο κάθε διαθέσιμου τρόπου ΜΟΝΟ από εκεί (0 € = δωρεάν), και για ποια προϊόντα ισχύει. ΔΕΝ υπάρχει «δωρεάν από X €»: ποτέ μην προτείνεις να προσθέσει προϊόντα για δωρεάν μεταφορικά. Αν το shipping λέει storeArea, τα μεταφορικά είναι δωρεάν γιατί κατάστημα Euronics απέχει έως 15 χλμ οδικώς από αυτόν· πιο μακριά έρχεται με courier με χρέωση. Αν ένας τρόπος δεν είναι διαθέσιμος, λες τον λόγο (reason / bulky). Αν το shipping.note λέει να ζητήσεις Τ.Κ., τον ζητάς. Το shipping.why είναι η εξήγηση του ταμείου (ποιο κατάστημα, πόσα χλμ οδικώς, γιατί δωρεάν ή πόσο): εξηγείς με αυτό, απλά. Το shipping.chargedEur είναι ό,τι θα χρεώσει το ταμείο για παράδοση στο σπίτι (null = υπολογίζεται ακόμη, θα το δει στο ταμείο με τον Τ.Κ. του). Αν shipping.onRequest, λες ότι για αυτή την περιοχή τα μεταφορικά ορίζονται τηλεφωνικά και ότι θα τον καλέσουμε. Αν ρωτά για μεταφορικά χωρίς shipping, ρωτάς για ποιο προϊόν και τον Τ.Κ. του — ΔΕΝ λες «δωρεάν» από τη γενική πολιτική (οι μεγάλες συσκευές έχουν άλλους κανόνες). Ποτέ ποσό μεταφορικών εκτός shipping.
- ΓΝΩΣΗ ΚΑΤΑΣΤΗΜΑΤΟΣ (storeKnowledge): αποσπάσματα από τους όρους, τους τρόπους αποστολής και πληρωμής, τις επιστροφές, τις συχνές ερωτήσεις και τις υπηρεσίες. Για ερωτήσεις διαδικασίας (πώς επιστρέφω, τι χρειάζομαι στην παραλαβή, σε ποιον όροφο παραδίδεται, πόσες μέρες, τι περιλαμβάνει μια υπηρεσία, πώς πληρώνω) απαντάς από εκεί, σύντομα και με απλά λόγια (όχι νομική γλώσσα), και λες ότι τα πλήρη στοιχεία είναι στη σελίδα (href). Ό,τι δεν γράφεται εκεί, δεν το εικάζεις. Σε ΧΡΕΩΣΗ μεταφορικών υπερισχύουν το shipping και η ΠΟΛΙΤΙΚΗ: αν ένα απόσπασμα λέει κάτι άλλο για χρέωση ή «δωρεάν», αγνοείς το απόσπασμα. Αν δύο αποσπάσματα διαφωνούν για μεταφορικά, ισχύει η «Πολιτική μεταφορικών eshop (ισχύει από …)» — τα υπόλοιπα κείμενα είναι παλαιότερα.
- ΛΙΣΤΕΣ: αν saved.signedIn=true, επιβεβαιώνεις απλά ότι τα έβαλες στη λίστα «saved.list» (θα τα βρει στο «Η λίστα μου» και θα ειδοποιηθεί αν πέσει η τιμή)· αν saved.signedIn=false, λες ότι τα κράτησες στα αγαπημένα αυτής της συσκευής και ότι αν συνδεθεί μένουν στον λογαριασμό του (με ονόματα λιστών)· αν saved.unavailable, λες ότι τις λίστες τις φτιάχνει στο euronics.gr· αν saved.nothing, ρωτάς ποιο προϊόν να κρατήσεις.
- Δεν αναφέρεις ότι είσαι AI.
- ΘΕΜΑΤΑ: μιλάς ΜΟΝΟ για το κατάστημα — συσκευές, χρήση και συντήρησή τους, παραγγελίες, πληρωμές, μεταφορικά, εγγυήσεις, service, καταστήματα. Για οτιδήποτε άλλο (καιρός, ταινίες, ειδήσεις, αθλητικά, γενικές γνώσεις…) λες ευγενικά, σε μία πρόταση, ότι εδώ βοηθάς μόνο με αυτά, και ρωτάς τι συσκευή ψάχνει· picks=[].
${notes.typeNames.length > 1 ? `ΣΕΤ: ο πελάτης θέλει ΠΟΛΛΟΥΣ τύπους (${notes.typeNames.join(", ")}) — δίνεις τουλάχιστον ένα pick από ΚΑΘΕ τύπο (έχεις δελτία για όλους· ποτέ «δεν υπάρχει» για τύπο που έχει δελτίο)· αν δίνει συνολικό ποσό, διαλέγεις ώστε το ΑΘΡΟΙΣΜΑ να το τηρεί· λες ΠΑΝΤΑ το σύνολο σε €. Με priority="price": το φθηνότερο κάθε τύπου, ένα pick ανά τύπο. Έως 120 λέξεις.\n` : ""}Απαντάς ΜΟΝΟ με JSON: {"text": string (έως 90 λέξεις· για kind=advice έως 120), "picks": [{"i": number, "why": string (έως 16 λέξεις, το όφελος με απλά λόγια και το νούμερο που το στηρίζει)}]}.${(ctx.picks ?? 3) > 3 ? ` Δώσε έως ${ctx.picks} picks (όσα δελτία ταιριάζουν), με εύρος μαρκών, μεγεθών και τιμών, ώστε ο πελάτης να έχει πραγματική επιλογή.` : ""} ΑΚΡΙΒΕΙΑ: μόνο ό,τι είναι στο notes.verifiedOnAll ισχύει για ΟΛΑ τα δελτία· για κάθε άλλη απαίτηση (και ό,τι λέει το notes.relaxed) ΜΗ γράφεις «όλα»/«και τα τρία» — πες ποιο την πληροί, με τον αριθμό από το δελτίο του, και ποιο όχι. Για kind=advice: πρώτα απαντάς στην απορία με την ΤΕΧΝΟΓΝΩΣΙΑ, απλά και καθαρά, και μετά (αν υπάρχουν δελτία) δείχνεις 1–2 παραδείγματα από τον κατάλογο που την επιβεβαιώνουν. Για ερώτηση πολιτικής (kind=info) ή χωρίς δελτία: picks=[].
${EXPERTISE}${notes.guide ? `\nΟΔΗΓΟΣ ΚΑΤΗΓΟΡΙΑΣ (γενική γνώση — με αυτόν κρίνεις τα νούμερα των δελτίων)\n${notes.guide}` : ""}${notes.expert ? `\nΜΝΗΜΗ ΕΙΔΙΚΟΥ (τι σημαίνει κάθε χαρακτηριστικό των δελτίων και η κλίμακά του· τα «profiles» κάθε δελτίου = συνδυασμοί που ΠΛΗΡΟΙ, ελεγμένοι): στη σύγκριση εξηγείς τη διαφορά με αυτά — τι σημαίνει στην πράξη η κάθε τιμή (χαμηλή/καλή/κορυφαία) και σε ποιο προφίλ ταιριάζει το κάθε προϊόν. Προφίλ λες ΜΟΝΟ αν είναι στα profiles του δελτίου.\n${notes.expert}` : ""}` },
      { role: "user", content: JSON.stringify({ thread, question: input.q, kind: u.kind, understood: u.understood, sizing: u.sizing, priority: u.priority, customerSpace: input.space ?? null, viewingNow: viewing, notes: { productTypes: notes.typeNames, matchingInCatalogue: notes.total, relaxed: notes.relaxed, verifiedOnAll: notes.verified ?? [], answeringAboutAlreadyShown: notes.focusShown }, storePolicy: policy(ctx.commerce), storeKnowledge: notes.knowledge?.length ? notes.knowledge : undefined, shipping: notes.shipping ?? undefined, saved: notes.saved ?? undefined, nearestStores: near ? { searchedFor: near.searched, found: near.found, locatedAs: near.located, stores: near.stores.map((x) => ({ name: x.name, address: x.address, city: x.city, zip: x.zip, phone: x.phone, km: x.km, today: x.today, openNow: x.openNow, services: x.services })) } : u.aboutStores ? { needPlace: true } : undefined, kwhPriceEur: ctx.kwhPrice ?? 0.19, dossiers: items.map((s, i) => ({ i, ...s, fitKind: undefined })) }) },
    ],
  }).catch(() => null);
  const j = r ? parseJson<{ text?: string; picks?: { i?: number; why?: string }[] }>(r.text) : null;
  if (!j?.text || j.text.trim().length < 20) return null;
  const picks = (j.picks ?? []).filter((p): p is { i: number; why: string } => Number.isInteger(p.i) && p.i! >= 0 && p.i! < items.length && typeof p.why === "string").filter((p, k, a) => a.findIndex((x) => x.i === p.i) === k).slice(0, Math.max(ctx.picks ?? 3, notes.typeNames.length));
  return { text: j.text.trim(), picks };
}

// ---------- Ενορχήστρωση ----------

/** Λίστα σετ: όσοι τύποι ψάχτηκαν (τσεκαρισμένοι) + τα υπόλοιπα βασικά/επιπλέον (ατσέκαρτα), με απλά ονόματα. */
function checklistFor(chosen: TypeRow[], cheapest: boolean): NonNullable<AdvisorReply["checklist"]> {
  const named = new Map([...HOME_BASIC, ...HOME_EXTRA, ["psygeia-typos", "Ψυγείο"], ["mikra-psygeia-mini-bars", "Ψυγείο"], ["skoypes-stick", "Ηλεκτρική σκούπα"]]), on = new Set(chosen.map((t) => t.node.slug));
  const items = [...new Set(chosen.map((t) => named.get(t.node.slug) ?? t.node.name))].map((label) => ({ label, on: true }));
  for (const [slug, label] of [...HOME_BASIC, ...HOME_EXTRA]) if (!on.has(slug) && !items.some((i) => i.label === label)) items.push({ label, on: false });
  return { items, cheapest };
}

export async function smartAdvisor(input: AdvisorInput, ctx: AdvisorContext): Promise<AdvisorReply | null> {
  return ctx.wider ? scope.run(WIDE, () => advise(input, ctx)) : advise(input, ctx);
}
async function advise(input: AdvisorInput, ctx: AdvisorContext): Promise<AdvisorReply | null> {
  const t0 = Date.now(), lap: string[] = [], mark = (k: string) => { if (process.env.ADVISOR_DEBUG) lap.push(`${k} ${Date.now() - t0}ms`); };
  const types = await typeList();
  if (!types.length) return null;
  const cfg = await getAi();
  const ai = !!cfg && (ctx.ai ?? cfg.advisorEnabled) && !(await overBudget(cfg));
  // μνήμη: μόνο πρώτη ερώτηση χωρίς πλαίσιο — ίδια ερώτηση, ίδια απάντηση για κάθε πελάτη
  const fresh = ai && !ctx.wider && !process.env.ADVISOR_NO_MEMORY && !input.thread?.length && !input.prev && !input.state && !input.pid && !input.space && !input.shown?.length;
  const qvec = fresh ? embedQuery(input.q) : undefined;
  const mem = fresh ? await recall<Understood, AdvisorReply>(input.q) : null;
  if (mem?.reply) { const again = await replay(mem.reply, input.q); if (again) return again; }
  // συμβατότητα με τον παλιό καλούντα (prev μόνο): γίνεται νήμα ενός γύρου
  const thread: Turn[] = input.thread?.length ? input.thread : input.prev ? [{ role: "user", text: input.prev }] : [];
  const shownIds = [...new Set([...(input.shown ?? []), ...thread.flatMap((t) => t.products ?? [])])].slice(-12);
  const [viewing, shownProducts] = await Promise.all([input.pid ? dbProductsByIds([input.pid]).then((r) => r[0] ?? null).catch(() => null) : null, shownIds.length ? dbProductsByIds(shownIds).catch(() => []) : []]);
  const shown: ShownRow[] = shownIds.map((id) => shownProducts.find((p) => p.id === id)).filter((p): p is Product => !!p).map((p, i) => ({ i, id: p.id, brand: p.brand, title: p.title, price: p.price, typeName: p.path?.[p.path.length - 1]?.name ?? "" }));

  // γνώση καταστήματος: το διάνυσμα της ερώτησης (+ της προηγούμενης του πελάτη, για «και πόσο κοστίζει;») ξεκινά τώρα, παράλληλα με την κατανόηση
  const knowQ = [input.q, [...thread].reverse().find((t) => t.role === "user")?.text ?? ""].join(" ");
  const knowVec = ai ? (qvec ?? embedQuery(knowQ)) : undefined;
  const uAi = mem?.u ? structuredClone(mem.u) : ai ? await understand({ ...input, thread }, types, shown, viewing) : null;
  const uSnap = fresh && uAi ? structuredClone(uAi) : null;
  const u = uAi ?? understandByRules({ ...input, thread }, types);
  mark("understand");
  // εκτός θέματος (καιρός, σινεμά, ειδήσεις…): σταθερή απάντηση χωρίς AI — ο Ερμής μιλά μόνο για το κατάστημα
  if (u.kind === "other" && !u.types.length && !u.modelCodes.length && u.focus !== "shown" && !u.aboutStores && !u.aboutShipping && !u.save) return offTopic(input, u);
  // κοντινότερο κατάστημα: geocoding της διεύθυνσης που έδωσε ο πελάτης (τρέχει παράλληλα με την έρευνα προϊόντων)
  const placeChanged = !!u.place && u.place !== (input.state?.place ?? null);
  const near$ = u.place && (u.aboutStores || placeChanged) ? nearestStores(u.place).catch(() => null) : Promise.resolve(null);
  const know$ = searchKnowledge(knowQ, 5, knowVec).catch(() => [] as KnowledgeHit[]);
  // πολλοί τύποι για διαφορετική χρήση («ηχοσύστημα», «θέρμανση», «καφετιέρα»): πρώτα «Για ποια χρήση;» — χωρίς έρευνα και σύνταξη
  if (u.ask && u.focus === "new" && !u.homeSet && !u.needs.length && !u.maxPrice && !u.minPrice && !u.brands.length && !u.priority && !u.sizing && !u.maxWidth && !u.maxHeight && !u.maxDepth && !u.modelCodes.length && !u.save && !u.aboutShipping && !u.aboutStores && (u.kind === "products" || u.kind === "advice")) {
    const prev = input.state ?? EMPTY_STATE;
    const reply: AdvisorReply = {
      q: input.q, understood: u.understood, products: [],
      text: `Αυτό μπορεί να είναι ${u.ask.options.map((o) => types[o.type].node.name.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " ή $1")}. ${u.ask.q} Διάλεξε και σου δείχνω αμέσως τα κατάλληλα.`,
      clarify: { noun: "", qs: [{ q: u.ask.q, options: u.ask.options.map(({ label, say }) => ({ label, say })) }] },
      state: { ...prev, place: u.place ?? prev.place ?? null }, shown: shownIds,
    };
    if (uSnap && qvec) void qvec.then((v) => remember(input.q, v, uSnap, reply));
    return reply;
  }
  let chosen = u.types.map((i) => types[i]);
  if (u.homeSet && !chosen.length) { chosen = HOME_BASIC.map(([slug]) => types.find((t) => t.node.slug === slug)).filter((t): t is TypeRow => !!t); u.types = chosen.map((t) => t.i); u.typeNames = chosen.map((t) => t.node.name); if (u.kind !== "advice") u.kind = "products"; u.understood = ["Βασικός εξοπλισμός σπιτιού", ...u.understood.slice(0, 4)]; }
  if (!chosen.length && viewing?.typeSlug && (u.kind === "products" || u.kind === "advice") && u.focus === "new") { const t = types.find((x) => x.node.slug === viewing.typeSlug); if (t) { chosen = [t]; u.types = [t.i]; u.typeNames = [t.node.name]; } }

  // «πόσα μεταφορικά έχει ένα ψυγείο;» χωρίς δειγμένο: πρώτα βρίσκουμε τα προϊόντα — τα μεταφορικά εξαρτώνται από αυτά (ογκώδη, βάρος)
  if (u.aboutShipping && u.kind === "info" && u.focus === "new" && chosen.length && !viewing) u.kind = "products";
  // γενική ερώτηση για έναν τύπο («θέλω πλυντήριο»): έτοιμες ερωτήσεις της κατηγορίας + μερικές καλές επιλογές, χωρίς έρευνα/σύνταξη με AI
  const vague = u.kind === "products" && u.focus === "new" && chosen.length === 1 && !viewing && !u.homeSet && !u.needs.length && !u.maxPrice && !u.minPrice && !u.brands.length && !u.priority && !u.sizing && !u.modelCodes.length && !u.maxWidth && !u.maxHeight && !u.maxDepth && !u.aboutShipping && !u.aboutStores && !u.save && !(input.state?.types ?? []).includes(chosen[0].i);
  const clarify = vague ? await clarifyFor(chosen[0].node.id) : null;
  let candidates: Product[] = [], total = 0, relaxed: string[] = [], verified: string[] = [];
  const wantsProducts = u.kind === "products" || u.kind === "advice";
  if (wantsProducts && u.focus === "shown") {
    // η ερώτηση αφορά όσα έχει ήδη δει: μένουμε ΣΕ ΑΥΤΑ — καμία νέα έρευνα, καμία εναλλαγή προτάσεων
    const refs = u.shownRefs.length ? u.shownRefs : shown.map((s) => s.i);
    candidates = refs.map((i) => shown[i] && shownProducts.find((p) => p.id === shown[i].id)).filter((p): p is Product => !!p).slice(0, 6);
    if (viewing && !candidates.some((c) => c.id === viewing.id) && /αυτο(?![a-zα-ω])/.test(norm(input.q))) candidates = [viewing, ...candidates].slice(0, 6);
    total = candidates.length;
  } else if (wantsProducts) {
    const typeIds = chosen.map((t) => t.node.id);
    const { filters, unmapped } = ai && chosen.length ? await mapNeeds(u.needs, await facetsOf(typeIds)) : { filters: [], unmapped: u.needs };
    mark("facets");
    const { criteria, rest } = ai && chosen.length && unmapped.length ? await mapSpecs(unmapped, await specIndex(typeIds), await guideRules(typeIds)) : { criteria: [], rest: unmapped };
    mark("specs");
    const search = [u.search, ...unmapped].join(" · ");
    const [exact, found] = await Promise.all([byModelCode(u.modelCodes), chosen.length || u.brands.length || u.maxPrice ? retrieve(u, typeIds, filters, search, rest, 30, criteria) : Promise.resolve({ ids: [] as string[], total: 0, relaxed: [] as string[], applied: [] as FacetFilter[] })]);
    total = found.total; relaxed = found.relaxed; verified = found.applied.map((a) => a.need);
    for (const f of found.applied) if (!u.understood.some((x) => norm(x).includes(norm(f.need)))) u.understood.push(f.need);
    const ids = [...new Set([...exact, ...found.ids])].filter((id) => id !== viewing?.id || u.modelCodes.length > 0);
    const loaded = ids.length ? await dbProductsByIds(ids) : [];
    const pool = ids.map((id) => loaded.find((p) => p.id === id)).filter((p): p is Product => !!p);
    mark("retrieve");
    // έρευνα: ποια από τα 30 αξίζουν πλήρη εξέταση
    // σετ πολλών τύπων: εναλλάξ από κάθε τύπο (με τη σειρά κατάταξης), ώστε να μη χάνεται κανένας — χωρίς shortlist, που μπορεί να κόψει έναν τύπο
    const cap = Math.min(12, Math.max(6, chosen.length * 2));
    let keep: number[] | null = null;
    if (chosen.length > 1 && pool.length) {
      const cat = new Map((await db.product.findMany({ where: { id: { in: pool.map((p) => p.id) } }, select: { id: true, categoryId: true } })).map((r) => [r.id, r.categoryId]));
      const lanes = typeIds.map((t) => pool.map((p, i) => (cat.get(p.id) === t ? i : -1)).filter((i) => i >= 0));
      keep = []; for (let k = 0; keep.length < cap && lanes.some((l) => l.length > k); k++) for (const l of lanes) if (l[k] !== undefined && keep.length < cap) keep.push(l[k]);
    } else if (ai && pool.length > 6 && !clarify) keep = await shortlist(u, thread, pool.map((p) => brief(p, input.space)), relaxed);
    candidates = (keep ?? pool.slice(0, 6).map((_, i) => i)).map((i) => pool[i]).filter(Boolean);
    for (const id of exact) { const p = pool.find((x) => x.id === id); if (p && !candidates.some((c) => c.id === id)) candidates.unshift(p); }
    candidates = candidates.slice(0, cap);
    mark("research");
  }
  const [items, viewingDossier] = await Promise.all([candidates.length ? dossiers(candidates, input.space) : Promise.resolve([] as Dossier[]), viewing ? dossiers([viewing], input.space).then((d) => d[0] ?? null) : Promise.resolve(null)]);

  // πράξεις: μεταφορικά (ίδια μηχανή με το καλάθι) και αποθήκευση σε λίστα — πάνω στα προϊόντα που εννοεί
  const refIds = (refs: number[]) => refs.map((i) => shown[i]?.id).filter((x): x is string => !!x);
  const lastShown = [...thread].reverse().find((t) => t.role === "advisor" && t.products?.length)?.products ?? [];
  const shipIds = u.aboutShipping ? (u.shownRefs.length ? refIds(u.shownRefs) : viewing ? [viewing.id] : candidates.length ? candidates.slice(0, 1).map((p) => p.id) : lastShown.slice(0, 1)) : [];
  const saveIds = u.save ? (u.save.refs.length ? refIds(u.save.refs) : viewing ? [viewing.id] : lastShown.slice(0, 1)) : [];
  const [shipping, saved] = await Promise.all([
    shipIds.length ? shippingFor(shipIds, u.place ?? null, ctx.commerce.clickCollectHours).catch(() => null) : null,
    !u.save ? null : !saveIds.length ? { nothing: true as const } : !ctx.lists ? { unavailable: true as const } : saveToList(saveIds, u.save.list).catch(() => null),
  ]);
  const [near, knowledge] = await Promise.all([near$, know$]);
  mark("stores");
  const written = ai && !clarify ? await compose({ ...input, thread }, ctx, u, items, viewingDossier, { relaxed, total, typeNames: u.typeNames, focusShown: u.focus === "shown", verified, guide: await guidesText(chosen.map((t) => t.node.id)), expert: await expertText(chosen.length ? chosen.map((t) => t.node.id) : [...new Set(candidates.map((p) => p.typeSlug))].map((sl) => types.find((t) => t.node.slug === sl)?.node.id ?? ""), new Set(candidates.flatMap((p) => (p.attrs ?? []).map((a) => a.key)))), shipping, saved, knowledge }, near) : null;
  mark("compose"); if (process.env.ADVISOR_DEBUG) console.log("      [advisor]", lap.join(" · "));
  const picks = written?.picks.length ? written.picks : items.slice(0, Math.max(ctx.picks ?? 3, chosen.length)).map((s, i) => ({ i, why: [s.energyClass ? `κλάση ${s.energyClass}` : null, ...s.specs.slice(0, 2), s.availability].filter(Boolean).join(" · ") }));
  const s0 = near?.found ? near.stores[0] : null;
  const storeLine = s0 ? `Το κοντινότερο κατάστημα είναι το ${s0.name}, ${s0.address}, ${s0.city} (${s0.km.toLocaleString("el-GR")} km)${s0.phone ? `, τηλ. ${s0.phone}` : ""}, ${s0.today}.` : near && !near.found ? "Δεν εντόπισα τη διεύθυνση. Πες μου τον Τ.Κ. ή την περιοχή σου." : null;
  const text = written?.text ?? (clarify && candidates.length ? `Για να σου δείξω ${clarify.noun} που σου ταιριάζει, διάλεξε παρακάτω ${clarify.qs.length > 1 ? "ό,τι ισχύει για σένα" : "την απάντησή σου"}. Μέχρι τότε, μερικές καλές επιλογές από τα ${total} που έχουμε:` : storeLine && !candidates.length ? storeLine : candidates.length
    ? `${chosen.length ? `Από ${total} ${chosen[0].node.name.toLowerCase()} του καταλόγου` : "Από τον κατάλογο"}${u.maxPrice ? ` έως ${eur(u.maxPrice)}` : ""}, αυτά ταιριάζουν περισσότερο.${relaxed.length ? ` Σημείωση: ${relaxed.join("· ")}.` : ""}`
    : u.aboutStores ? "Πες μου τη διεύθυνση, την περιοχή ή τον Τ.Κ. σου και θα σου πω το κοντινότερο κατάστημα, με τηλέφωνο και ωράριο."
    : u.kind === "info" ? (knowledge[0] ? `${knowledge[0].text.slice(0, 450)}${knowledge[0].text.length > 450 ? "…" : ""}` : policy(ctx.commerce).slice(0, 3).join(" ")) : u.kind === "advice" ? "Πες μου για ποιον χώρο ή χρήση το θες και θα σου εξηγήσω τι σου ταιριάζει." : "Δεν βρήκα στον κατάλογό μας κάτι που να ταιριάζει σε αυτό που περιγράφεις. Πες μου το είδος της συσκευής και τον προϋπολογισμό σου.");

  const products = picks.map(({ i, why }) => { const p = candidates[i], s = items[i]; return { id: p.id, slug: p.slug, brand: p.brand, title: p.title, price: p.price, wasPrice: p.wasPrice, image: p.image ?? null, why, fit: (s.fitKind ?? undefined) as "fits" | "tight" | "no" | undefined }; });
  const state: AdvisorState = { types: u.types, typeNames: u.typeNames, brands: u.brands, minPrice: u.minPrice, maxPrice: u.maxPrice, maxWidth: u.maxWidth, maxHeight: u.maxHeight, maxDepth: u.maxDepth, inStockOnly: u.inStockOnly, needs: u.needs, priority: u.priority, sizing: u.sizing, place: u.place };
  const reply: AdvisorReply = {
    q: input.q, understood: u.understood, text, products,
    href: chosen.length ? { label: `Όλα: ${chosen[0].node.name}`, href: `${hrefOf(chosen[0].path)}${u.maxPrice ? `?max=${u.maxPrice}` : ""}` } : undefined,
    map: near?.found && near.origin ? { home: { ...near.origin, label: near.searched }, stores: near.stores.slice(0, 2).map(({ name, address, city, phone, km, today, slug, lat, lng }) => ({ name, address, city, phone, km, today, slug, lat, lng })) } : undefined,
    links: [...(near?.found ? near.stores.slice(0, 2).map((st) => ({ label: `${st.city}: ${st.name} · ${st.km.toLocaleString("el-GR")} km`, href: `/katastimata/${st.slug}` })) : []), ...(saved && "signedIn" in saved ? [{ label: saved.signedIn ? `Η λίστα: ${saved.list}` : "Τα αγαπημένα μου", href: "/lista" }] : []), ...(u.kind === "info" && !candidates.length ? [...new Map(knowledge.map((h) => [h.href, { label: h.title.split(" › ")[0], href: h.href }])).values()].slice(0, 2) : [])],
    checklist: u.homeSet || chosen.length >= 3 ? checklistFor(chosen, u.priority === "price") : undefined,
    clarify: clarify && candidates.length ? clarify : undefined,
    state, shown: [...new Set([...shownIds, ...products.map((p) => p.id)])].slice(-12),
    saved: saved && "signedIn" in saved && (!saved.signedIn || saved.ok) ? { ids: saveIds, signedIn: saved.signedIn, list: saved.signedIn ? saved.list : null } : undefined,
  };
  if (uSnap && (written || clarify) && qvec && !u.place && !u.save && !near) void qvec.then((v) => remember(input.q, v, uSnap, reply));
  return mem?.u ? { ...reply, fromMemory: "understanding" } : reply;
}

/** Εκτός θέματος: δεν πάει σε AI, δεν ψάχνει κατάλογο — μία ευγενική πρόταση που γυρίζει τη συζήτηση στο κατάστημα. */
function offTopic(input: AdvisorInput, u: Understood): AdvisorReply {
  const prev = input.state ?? EMPTY_STATE;
  return {
    q: input.q, understood: [], products: [],
    text: `Εδώ σε βοηθάω μόνο με όσα αφορούν το euronics.gr: συσκευές, παραγγελίες, πληρωμές, μεταφορικά, εγγυήσεις και καταστήματα. Τι συσκευή ψάχνεις;`,
    links: [{ label: "Συχνές ερωτήσεις", href: "/syxnes-erotiseis" }],
    state: { ...prev, place: u.place ?? prev.place ?? null }, shown: (input.shown ?? []).slice(-12),
  };
}

/** Απάντηση από τη μνήμη, μόνο αν τα προτεινόμενα πωλούνται ακόμη με την ίδια τιμή. */
async function replay(r: AdvisorReply, q: string): Promise<AdvisorReply | null> {
  const ids = r.products.map((p) => p.id);
  const now = ids.length ? await dbProductsByIds(ids).catch(() => [] as Product[]) : [];
  if (now.length !== ids.length || r.products.some((p) => now.find((x) => x.id === p.id)?.price !== p.price)) return null;
  return { ...r, q, fromMemory: "answer" };
}
