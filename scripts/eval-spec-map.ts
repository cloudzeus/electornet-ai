/**
 * Μέτρηση: πόσες ετικέτες αρχείου βρίσκουν το σωστό δικό μας χαρακτηριστικό στο βήμα «Χαρακτηριστικά» της εισαγωγής — με τους
 * κανόνες μόνους τους και όπως δουλεύει ο οδηγός (κανόνες + αυτόματη πρόταση AI + δεύτερη γνώμη, μία πρόταση ανά γεμάτο χαρακτηριστικό). Κάθε αλλαγή στους κανόνες
 * (lib/data-import, lib/catalog/foreign-import/core) ή στην εντολή του AI (spec-ai-core) μετριέται εδώ — όχι «μου φαίνεται καλύτερο».
 *
 *   npx tsx --conditions=react-server scripts/eval-spec-map.ts        # μόνο οι κανόνες: χωρίς βάση, χωρίς κόστος
 *   npx tsx --conditions=react-server scripts/eval-spec-map.ts --ai   # και το AI: 12 κλήσεις (περίπου 0,01 $), στο AiUsage ως «eval-spec-map»
 *
 * Δεδομένα (eval-spec-map.data.json): δημόσια ονόματα και τιμές χαρακτηριστικών του καταλόγου μας για 4 κατηγορίες, και οι ετικέτες
 * Icecat των ίδιων προϊόντων. Κανένα στοιχείο προμηθευτή. Οι σωστές απαντήσεις σημειώθηκαν με το χέρι πριν τρέξει οτιδήποτε· τα σετ Β
 * και Γ είναι γραμμένα από εμάς (όχι από αρχείο προμηθευτή), άρα δείχνουν τάση, όχι βεβαιότητα.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { matchLabels, type LabelStat } from "../lib/data-import/label-match";
import { decideMatches } from "../lib/data-import/value-evidence";
import { moreSuggestions, meaningSuggestions } from "../lib/catalog/foreign-import/core";
import { SPEC_AI_SYSTEM, specAiUser, readSpecAi, withDoubts, type SpecAiAsk, type SpecAiPick } from "../lib/catalog/import-hub/spec-ai-core";

type Def = { name: string; options: string[] | null };
type Cat = { slug: string; name: string; defs: Def[]; labels: { label: string; samples: string[] }[] };
const data = JSON.parse(fs.readFileSync(path.join(__dirname, "eval-spec-map.data.json"), "utf8")) as { cats: Cat[]; existing: Record<string, { value: string; count: number }[]> };
const cats = data.cats, existing = data.existing;

type L = { label: string; samples: string[]; truth: string[] };
// Α: αληθινές ετικέτες Icecat του καταλόγου· η σωστή απάντηση σημειώθηκε με το χέρι ΠΡΙΝ τρέξει οτιδήποτε. Ό,τι δεν είναι εδώ = «καμία».
const TRUTH_A: Record<string, Record<string, string[]>> = {
  tileoraseis: { "Τύπος HD": ["Ανάλυση Οθόνης"], "Σχήμα οθόνης": ["Σχεδιασμός Panel"], "Μέγεθος οθόνης": ["Εύρος Οθόνης"], "Τεχνολογία οθόνης": ["Τεχνολογία Panel"], "Εμφάνιση διαγωνίου (μετρικό)": ["Εύρος Οθόνης"], "Φυσικός ρυθμός ανανέωσης": ["Ρυθμός Ανανέωσης Εικόνας"], "Wi-Fi πρότυπα": ["WiFi"], "Εγκατεστημένο λειτουργικό σύστημα": ["Smart TV"], "Σύστημα μορφής ψηφιακού σήματος": ["Δέκτης DVB-T2", "Δορυφορικός Δέκτης"] },
  foyrnoi: { "Καθαρή χωρητικότητα φούρνου": ["Χωρητικότητα Φούρνου"], "Συνολική χωρητικότητα εσωτερικού/ών φούρνου/ων": ["Χωρητικότητα Φούρνου"], "Συμμόρφωση εξοικονόμησης ενέργειας": ["Ενεργειακή Κλάση"], "Πλάτος": ["Πλάτος"], "Τύπος ελέγχου": ["Διακόπτες"], "Τύπος καθαρισμού": ["Πυρόλυση"], "Τύπος χρονοδιακόπτη": ["Ρολόι"] },
  psygeiokatapsyktes: { "Χρώμα προϊόντος": ["Χρώμα"], "Συμμόρφωση εξοικονόμησης ενέργειας": ["Ενεργειακή Κλάση"], "Ύψος": ["Ύψος σε (m)"], "Πλάτος": ["Πλάτος"], "Σύστημα ψύξης": ["Τύπος Ψύξης"], "Είδος οθόνης": ["Οθόνη Ενδείξεων"], "Θέση οθόνης": ["Οθόνη Ενδείξεων"] },
  "kinita-smartphones": { "Χρώμα προϊόντος": ["Χρώμα"], "Πλατφόρμα": ["Λειτουργικό"], "Γενιά κινητού δικτύου": ["4G/5G"], "Χωρητικότητα κάρτας SIM": ["Dual Sim"], "Επεξεργαστής αριθμό των πυρήνων": ["Πλήθος Πυρήνων"], "Εσωτερική μνήμη RAM": ["Μνήμη Ram"], "Εσωτερική χωρητικότητα αποθήκευσης": ["Χωρητικότητα"], "Μέγεθος οθόνης": ["Μέγεθος Οθόνης", "Εύρος Οθόνης"], "Ανάλυση οπίσθιας κάμερας (αριθμητικά)": ["Βασική Κάμερα"], "Βήμα εικονοστοιχείων": ["Ανάλυση Οθόνης"] },
};
// αμφίσημες: εκτός μέτρησης
const SKIP_A: Record<string, string[]> = { tileoraseis: ["Έκδοση Bluetooth", "Τύπος επιλογέα συντονισμού"], foyrnoi: ["Μέγεθος φούρνου", "Πλάτος διαμερίσματος εγκατάστασης"], psygeiokatapsyktes: ["Μεντεσές"], "kinita-smartphones": ["Πρότυπα 4G", "Πρότυπο 5G", "Πρότυπα 3G"] };
const l = (label: string, samples: string[], ...truth: string[]): L => ({ label, samples, truth });
// Β: αγγλικές επικεφαλίδες, Γ: σύντομες ελληνικές όπως τις γράφει ένας προμηθευτής. Γραμμένες από εμένα (όχι από αρχείο προμηθευτή).
const SET_B: Record<string, L[]> = {
  tileoraseis: [l("Screen size", ['55"', '65"', '43"'], "Εύρος Οθόνης"), l("Panel type", ["OLED", "QLED", "LED"], "Τεχνολογία Panel"), l("Resolution", ["4K Ultra HD", "Full HD"], "Ανάλυση Οθόνης"), l("Refresh rate", ["50 Hz", "100 Hz", "120 Hz"], "Ρυθμός Ανανέωσης Εικόνας"), l("Operating system", ["Tizen", "webOS", "Android TV"], "Smart TV"), l("Curved", ["No", "Yes"], "Σχεδιασμός Panel"), l("Wireless LAN", ["Yes"], "WiFi"), l("Hotel mode", ["Yes", "No"], "Λειτουργία ξενοδοχείου"), l("Satellite tuner", ["DVB-S2"], "Δορυφορικός Δέκτης"), l("Terrestrial tuner", ["DVB-T2"], "Δέκτης DVB-T2"), l("HDMI ports", ["3", "4"]), l("Speaker power", ["20 W", "40 W"]), l("VESA", ["200x200", "300x300"]), l("Weight", ["14 kg", "21 kg"]), l("Energy class", ["E", "F", "G"]), l("Aspect ratio", ["16:9"])],
  foyrnoi: [l("Capacity", ["65 L", "71 L", "72 L"], "Χωρητικότητα Φούρνου"), l("Energy efficiency class", ["A", "A+"], "Ενεργειακή Κλάση"), l("Cleaning", ["Pyrolytic", "Catalytic", "Steam"], "Πυρόλυση"), l("Controls", ["Knobs", "Touch"], "Διακόπτες"), l("Cooking functions", ["8", "10", "13"], "Τρόποι Ψησίματος"), l("Steam", ["Yes", "No"], "Πρόγραμμα Ατμού"), l("Child lock", ["Yes"], "Ασφάλεια κλειδώματος"), l("Timer", ["Digital", "Mechanical"], "Ρολόι"), l("Width", ["60 cm", "59.5 cm"], "Πλάτος"), l("Wi-Fi", ["Yes", "No"], "Συνδεσιμότητα"), l("Grill power", ["1300 W"]), l("Colour", ["Inox", "Black"]), l("Voltage", ["220-240 V"]), l("Net weight", ["30 kg"]), l("Number of trays", ["2"])],
  psygeiokatapsyktes: [l("Cooling", ["No Frost", "Low Frost", "Static"], "Τύπος Ψύξης"), l("Energy class", ["E", "D", "C"], "Ενεργειακή Κλάση"), l("Colour", ["Inox", "White", "Black"], "Χρώμα"), l("Display", ["Yes", "LED", "No"], "Οθόνη Ενδείξεων"), l("Height", ["186 cm", "203 cm"], "Ύψος σε (m)"), l("Width", ["60 cm", "59.5 cm"], "Πλάτος"), l("Wi-Fi", ["Yes", "No"], "Συνδεσιμότητα"), l("Ice maker", ["Yes", "No"], "Παγομηχανή", "Μηχανισμός για Παγάκια"), l("Water dispenser", ["Yes", "No"], "Βρυσάκι Νερού"), l("Reversible door", ["Yes"], "Δυνατότητα Αλλαγής Φοράς Πόρτας"), l("Antibacterial", ["Yes"], "Αντιβακτηριδιακό"), l("Noise level", ["35 dB", "39 dB"]), l("Total capacity", ["360 L"]), l("Freezer capacity", ["104 L"]), l("Climate class", ["SN-T"]), l("Refrigerant", ["R600a"]), l("Depth", ["66 cm"])],
  "kinita-smartphones": [l("RAM", ["8 GB", "12 GB"], "Μνήμη Ram"), l("Storage", ["128 GB", "256 GB"], "Χωρητικότητα"), l("Display size", ['6.1"', '6.7"'], "Μέγεθος Οθόνης", "Εύρος Οθόνης"), l("Main camera", ["50 MP", "200 MP"], "Βασική Κάμερα"), l("CPU cores", ["8"], "Πλήθος Πυρήνων"), l("Dual SIM", ["Yes", "No"], "Dual Sim"), l("Display resolution", ["1080 x 2340", "1440 x 3120"], "Ανάλυση Οθόνης"), l("Network", ["5G", "4G"], "4G/5G"), l("Colour", ["Black", "Blue"], "Χρώμα"), l("OS", ["Android 14", "iOS 17"], "Λειτουργικό"), l("Battery", ["5000 mAh"]), l("Front camera", ["12 MP"]), l("Weight", ["190 g"]), l("Charging", ["45 W"]), l("Bluetooth", ["5.3"]), l("IP rating", ["IP68"])],
};
const SET_C: Record<string, L[]> = {
  tileoraseis: [l("Ίντσες", ["55", "65", "43"], "Εύρος Οθόνης"), l("Τύπος οθόνης", ["OLED", "QLED", "LED"], "Τεχνολογία Panel"), l("Ανάλυση", ["4K", "Full HD", "HD Ready"], "Ανάλυση Οθόνης"), l("Hz", ["50", "100", "120"], "Ρυθμός Ανανέωσης Εικόνας"), l("Λειτουργικό", ["Tizen", "webOS", "Google TV"], "Smart TV"), l("Κυρτή", ["Όχι", "Ναι"], "Σχεδιασμός Panel"), l("Ασύρματη σύνδεση", ["Ναι"], "WiFi"), l("Hotel mode", ["Ναι", "Όχι"], "Λειτουργία ξενοδοχείου"), l("Δορυφορικός", ["Ναι", "DVB-S2"], "Δορυφορικός Δέκτης"), l("Επίγειος δέκτης", ["DVB-T2"], "Δέκτης DVB-T2"), l("Θύρες HDMI", ["3", "4"]), l("Ισχύς ηχείων", ["20W", "40W"]), l("VESA", ["200x200", "300x300"]), l("Βάρος", ["14 kg", "21 kg"]), l("Ενεργ. κλάση", ["E", "F", "G"])],
  foyrnoi: [l("Λίτρα", ["65", "71", "72"], "Χωρητικότητα Φούρνου"), l("Ενεργ. κλάση", ["A", "A+"], "Ενεργειακή Κλάση"), l("Καθαρισμός", ["Πυρολυτικός", "Καταλυτικός", "Υδρόλυση"], "Πυρόλυση"), l("Χειρισμός", ["Διακόπτες", "Αφής"], "Διακόπτες"), l("Λειτουργίες ψησίματος", ["8", "10", "13"], "Τρόποι Ψησίματος"), l("Ατμός", ["Ναι", "Όχι"], "Πρόγραμμα Ατμού"), l("Κλείδωμα για παιδιά", ["Ναι"], "Ασφάλεια κλειδώματος"), l("Χρονοδιακόπτης", ["Ψηφιακός", "Μηχανικός"], "Ρολόι"), l("Πλάτος εκ.", ["60", "59,5"], "Πλάτος"), l("WiFi", ["Ναι", "Όχι"], "Συνδεσιμότητα"), l("Ισχύς grill", ["1300 W"]), l("Χρώμα", ["Inox", "Μαύρο"]), l("Τάση", ["220-240 V"]), l("Βάρος", ["30 kg"]), l("Ταψιά", ["2"])],
  psygeiokatapsyktes: [l("Ψύξη", ["No Frost", "Low Frost", "Στατική"], "Τύπος Ψύξης"), l("Ενεργειακή", ["E", "D", "C"], "Ενεργειακή Κλάση"), l("Απόχρωση", ["Inox", "Λευκό", "Μαύρο"], "Χρώμα"), l("Οθόνη", ["Ναι", "LED", "Όχι"], "Οθόνη Ενδείξεων"), l("Ύψος (εκ.)", ["186", "203"], "Ύψος σε (m)"), l("Πλάτος (εκ.)", ["60", "59,5"], "Πλάτος"), l("Wi-Fi", ["Ναι", "Όχι"], "Συνδεσιμότητα"), l("Παγάκια", ["Ναι", "Όχι"], "Παγομηχανή", "Μηχανισμός για Παγάκια"), l("Παροχή νερού", ["Ναι", "Όχι"], "Βρυσάκι Νερού"), l("Αναστρέψιμη πόρτα", ["Ναι"], "Δυνατότητα Αλλαγής Φοράς Πόρτας"), l("Αντιβακτηριακή προστασία", ["Ναι"], "Αντιβακτηριδιακό"), l("Θόρυβος dB", ["35", "39"]), l("Συνολικά λίτρα", ["360"]), l("Λίτρα κατάψυξης", ["104"]), l("Κλιματική κλάση", ["SN-T"]), l("Ψυκτικό", ["R600a"]), l("Βάθος (εκ.)", ["66"])],
  "kinita-smartphones": [l("RAM (GB)", ["8", "12"], "Μνήμη Ram"), l("Αποθηκευτικός χώρος", ["128 GB", "256 GB"], "Χωρητικότητα"), l("Οθόνη (ίντσες)", ["6,1", "6,7"], "Μέγεθος Οθόνης", "Εύρος Οθόνης"), l("Κύρια κάμερα", ["50 MP", "200 MP"], "Βασική Κάμερα"), l("Πυρήνες", ["8"], "Πλήθος Πυρήνων"), l("Δύο κάρτες SIM", ["Ναι", "Όχι"], "Dual Sim"), l("Ανάλυση", ["1080 x 2340", "1440 x 3120"], "Ανάλυση Οθόνης"), l("Δίκτυο", ["5G", "4G"], "4G/5G"), l("Απόχρωση", ["Μαύρο", "Μπλε"], "Χρώμα"), l("Σύστημα", ["Android 14", "iOS 17"], "Λειτουργικό"), l("Μπαταρία", ["5000 mAh"]), l("Κάμερα selfie", ["12 MP"]), l("Βάρος", ["190 g"]), l("Φόρτιση", ["45 W"]), l("Bluetooth", ["5.3"]), l("Αδιάβροχο", ["IP68"])],
};
const setA = (c: Cat): L[] => (c.labels ?? []).filter((x) => !SKIP_A[c.slug]?.includes(x.label)).map((x) => ({ label: x.label, samples: x.samples.slice(0, 5), truth: TRUTH_A[c.slug]?.[x.label] ?? [] }));
const SETS: [string, (c: Cat) => L[]][] = [["Α Icecat (αληθινές)", setA], ["Β αγγλικές", (c) => SET_B[c.slug]], ["Γ σύντομες ελληνικές", (c) => SET_C[c.slug]]];

// τα δύο αυτόματα πεδία δεν είναι στόχοι ετικέτας
const AUTO = new Set(["Εταιρία", "Εύρος τιμής"]);
const targets = (c: Cat) => c.defs.filter((d) => !AUTO.has(d.name)).map((d) => ({ key: d.name, name: d.name, existing: existing[d.name] ?? [], options: d.options ?? [] }));

type Prop = { key: string | null; sure: boolean };
/** Οι κανόνες με τη σειρά του server (specCellLabelsFor), με άδεια μνήμη όπως είναι σήμερα στην παραγωγή. `sure` = μπαίνει μόνο του. */
function rules(c: Cat, labels: L[]): Prop[] {
  const td = targets(c), stats: LabelStat[] = labels.map((x) => ({ label: x.label, count: 10, samples: x.samples }));
  const matches = matchLabels(stats, td, {});
  const decided = decideMatches(stats.map((st, i) => ({ ...st, key: matches[i].key, how: matches[i].how })), td.map((d) => ({ key: d.key, name: d.name, existing: d.existing })));
  const meant = meaningSuggestions(moreSuggestions(stats.map((st, i) => ({ ...st, ...matches[i], ...decided[i] })), td), td);
  return meant.labels.map((x) => ({ key: x.key && !x.key.startsWith("field:") ? x.key : null, sure: !!(x as { sure?: boolean }).sure }));
}

let cost = 0, model = "";
/** Το ερώτημα όπως το στέλνει η οθόνη: στόχοι που δεν γέμισαν βέβαια, ετικέτες που δεν μπήκαν βέβαια· μαζί η δεύτερη γνώμη. */
async function askAi(c: Cat, labels: L[], r: Prop[]): Promise<SpecAiPick[]> {
  const { chat, getAi, parseJson } = await import("../lib/ai/openrouter");
  const taken = new Set(r.filter((x) => x.sure && x.key).map((x) => x.key)), open = targets(c).filter((d) => !taken.has(d.key));
  const free = labels.map((x, i) => ({ x, i })).filter(({ i }) => !(r[i].sure && r[i].key)).slice(0, 60);
  const ask: SpecAiAsk = { group: c.name, targets: open.map((d) => ({ key: d.key, values: d.existing.slice(0, 8).map((e) => e.value) })), labels: free.map(({ x, i }) => ({ key: String(i), label: x.label, samples: x.samples.slice(0, 5) })) };
  if (!ask.targets.length || !ask.labels.length) return [];
  const cfg = (await getAi())!;
  const res = await chat({ feature: "eval-spec-map", messages: [{ role: "system", content: SPEC_AI_SYSTEM }, { role: "user", content: JSON.stringify(specAiUser(ask)) }], json: true, maxTokens: Math.max(cfg.maxTokens, 2000), reasoning: "low", timeoutMs: 60000 })
    .catch((e) => { console.error("  [AI]", String(e).slice(0, 160)); return null; });
  if (!res) return [];
  cost += res.costUsd ?? 0; model = res.model;
  const checks = free.filter(({ i }) => r[i].key && open.some((d) => d.key === r[i].key)).map(({ i }) => ({ target: r[i].key!, label: String(i) }));
  return withDoubts(readSpecAi(parseJson<unknown>(res.text), ask), checks);
}

type Score = { pos: number; ok: number; wrong: number; fp: number; miss: number; errs: string[] };
const fresh = (): Score => ({ pos: 0, ok: 0, wrong: 0, fp: 0, miss: 0, errs: [] });
const right = (x: L, p: string | null) => !!p && x.truth.includes(p);
function score(labels: L[], pick: (string | null)[], c: Cat, s: Score) {
  labels.forEach((x, i) => {
    const p = pick[i];
    if (x.truth.length) { s.pos++; if (!p) s.miss++; else if (right(x, p)) s.ok++; else { s.wrong++; s.errs.push(`${c.slug}: «${x.label}» → «${p}», σωστό «${x.truth[0]}»`); } }
    else if (p) { s.fp++; s.errs.push(`${c.slug}: «${x.label}» → «${p}», δεν έχει αντίστοιχο`); }
  });
}
const line = (name: string, s: Score) => console.log(`${name.padEnd(34)} σωστές ${String(s.ok).padStart(3)}/${s.pos} (${Math.round((100 * s.ok) / Math.max(1, s.pos))}%) · λάθος ${s.wrong + s.fp} · χωρίς πρόταση ${s.miss}`);

async function main() {
  const withAi = process.argv.includes("--ai");
  if (withAi) { const { getAi, overBudget } = await import("../lib/ai/openrouter"); const cfg = await getAi(); if (!cfg || (await overBudget(cfg).catch(() => false))) { console.log("AI: δεν έχει ρυθμιστεί ή πέρασε το ημερήσιο όριο."); process.exit(1); } }
  const all = { rules: fresh(), wizard: fresh() };
  // δεύτερη γνώμη: τι έγινε κάθε αβέβαιη πρόταση των κανόνων αφού την είδε το AI
  const second = { right: { confirmed: 0, replaced: 0, flagged: 0 }, wrong: { confirmed: 0, fixed: 0, replaced: 0, flagged: 0 } }, sureWrong: string[] = [], notes: string[] = [], hidden: string[] = [];
  for (const [setName, f] of SETS) {
    const m = { rules: fresh(), wizard: fresh() };
    for (const c of cats) {
      const labels = f(c), r = rules(c, labels), taken = new Set(r.filter((x) => x.sure && x.key).map((x) => x.key));
      for (const s of [m.rules, all.rules]) score(labels, r.map((x) => x.key), c, s);
      // αβέβαιη πρόταση προς χαρακτηριστικό που γέμισε ήδη βέβαιη ετικέτα: στην οθόνη δεν είναι πρόταση (η ετικέτα πάει στα υπόλοιπα)
      r.forEach((x, i) => { if (x.key && !x.sure && taken.has(x.key)) { if (!right(labels[i], x.key)) hidden.push(`${c.slug}: «${labels[i].label}» → «${x.key}»`); r[i] = { key: null, sure: false }; } });
      r.forEach((x, i) => { if (x.sure && x.key && !right(labels[i], x.key)) sureWrong.push(`${c.slug}: «${labels[i].label}» → «${x.key}»`); });
      if (!withAi) continue;
      const picks = await askAi(c, labels, r), final = r.map((x, i) => (x.sure && x.key ? x.key : picks.find((p) => !p.doubt && p.label === String(i))?.target ?? x.key));
      for (const s of [m.wizard, all.wizard]) score(labels, final, c, s);
      r.forEach((x, i) => {
        if (!x.key || x.sure) return;
        const p = picks.find((o) => !o.doubt && o.label === String(i)), flagged = picks.some((o) => o.doubt && o.label === String(i) && o.target === x.key), ok = right(labels[i], x.key);
        const what = p?.target === x.key ? "confirmed" : p ? (ok ? "replaced" : right(labels[i], p.target) ? "fixed" : "replaced") : flagged ? "flagged" : null;
        if (!what) return;
        if (ok) second.right[what as "confirmed" | "replaced" | "flagged"]++; else second.wrong[what as "confirmed" | "fixed" | "replaced" | "flagged"]++;
        if ((ok && what !== "confirmed") || (!ok && what === "confirmed")) notes.push(`${c.slug}: «${labels[i].label}» → «${x.key}» (${ok ? "σωστή" : "λάθος"}) · ${what === "flagged" ? "σημάδι" : what === "confirmed" ? "το AI συμφώνησε" : `το AI έβαλε «${p!.target}»`}`);
      });
    }
    console.log(`\n=== ${setName}: ${m.rules.pos} ετικέτες με σωστή απάντηση, ${cats.reduce((n, c) => n + f(c).filter((x) => !x.truth.length).length, 0)} χωρίς αντίστοιχο`);
    line("κανόνες μόνοι τους", m.rules);
    if (withAi) line("όπως ο οδηγός (κανόνες + AI)", m.wizard);
  }
  console.log("\n=== ΣΥΝΟΛΟ");
  line("κανόνες μόνοι τους", all.rules);
  if (withAi) line("όπως ο οδηγός (κανόνες + AI)", all.wizard);
  console.log(`\nΛάθη των κανόνων:\n  ${all.rules.errs.join("\n  ") || "—"}`);
  console.log(`\nΒέβαιες προτάσεις κανόνων που είναι λάθος (μπαίνουν μόνες τους, δεν τις βλέπει το AI): ${sureWrong.length}${sureWrong.length ? `\n  ${sureWrong.join("\n  ")}` : ""}`);
  console.log(`\nΛάθη των κανόνων που δεν φαίνονται ποτέ ως πρόταση (το χαρακτηριστικό τους το έχει ήδη γεμίσει βέβαιη ετικέτα): ${hidden.length}${hidden.length ? `\n  ${hidden.join("\n  ")}` : ""}`);
  if (withAi) {
    console.log(`\nΛάθη όπως ο οδηγός:\n  ${all.wizard.errs.join("\n  ") || "—"}`);
    console.log(`\nΔεύτερη γνώμη στις αβέβαιες προτάσεις των κανόνων:`);
    console.log(`  σωστές: το AI συμφώνησε ${second.right.confirmed} · τις άλλαξε ${second.right.replaced} · πήραν σημάδι ${second.right.flagged}`);
    console.log(`  λάθος:  το AI συμφώνησε ${second.wrong.confirmed} · τις διόρθωσε ${second.wrong.fixed} · τις άλλαξε σε άλλο λάθος ${second.wrong.replaced} · πήραν σημάδι ${second.wrong.flagged}`);
    if (notes.length) console.log(`  ${notes.join("\n  ")}`);
    console.log(`\nAI: ${model || "—"} · κόστος ${cost.toFixed(4)} $`);
  }
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
