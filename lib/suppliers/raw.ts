import "server-only";
import { db } from "@/lib/db";
import { dataSheets, readWorkbook } from "@/lib/catalog/foreign-import/read";
import { parseSource } from "@/lib/catalog/xml-import/feed";
import { feedBytes } from "@/lib/catalog/xml-import/snapshot";
import { noteFor, rawView, RAW_ROWS, type RawVia, type RawView } from "./raw-core";

/**
 * **Η προεπισκόπηση της πηγής: δείξε μου τι μας ήρθε.** Τέσσερις πηγές, ένα παράθυρο — το Excel και το CSV από τα
 * αποθηκευμένα bytes του προχείρου, το XML και το Keyvoto από το τελευταίο αντίγραφο του feed, και μια παλιά εισαγωγή
 * από τις γραμμές που κράτησε. Μόνο ανάγνωση: δεν κατεβάζει τίποτα καινούργιο αν υπάρχει αντίγραφο.
 */
export type RawRef = { name: string; jobId: string | null; draftId: string | null; feedId?: string | null };
export type RawResult = { view: RawView } | { note: string };
/** Η πηγή διαβασμένη ολόκληρη. Η προεπισκόπηση κρατά έξι γραμμές, το φύλλο εκκρεμοτήτων τις θέλει όλες. */
export type RawSrc = { via: RawVia; heads: string[]; body: string[][]; total: number; note?: string };

const num = (v: unknown) => (Number.isInteger(v) ? (v as number) : 0);

/**
 * Τα χαρακτηριστικά που χρησιμοποιούμε πραγματικά στον κατάλογο, για να ζητηθούν από τον προμηθευτή μόνο όσα κενά του
 * έχουν νόημα για εμάς. Όριο 5 προϊόντα: μια ετικέτα που υπάρχει σε ένα μόνο είδος είναι τυπογραφικό, όχι πρότυπο.
 */
const SPEC_MIN = 5;
export async function ourSpecKeys(): Promise<Set<string>> {
  const rows = await db.$queryRaw<{ k: string }[]>`SELECT lower("key") AS k FROM "Spec" GROUP BY lower("key") HAVING count(DISTINCT "productId") >= ${SPEC_MIN}`;
  return new Set(rows.map((r) => r.k.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ς/g, "σ").replace(/\s+/g, " ").trim()));
}
const extVia = (name: string): RawVia => (/\.csv$/i.test(name) ? "csv" : "xlsx");

export async function loadFileRaw(ref: RawRef): Promise<RawResult> {
  const s = await readSource(ref);
  return "note" in s ? s : { view: rawView(s.src.via, s.src.heads, s.src.body, s.src.total, s.src.note, await ourSpecKeys()) };
}

export async function readSource(ref: RawRef): Promise<{ src: RawSrc } | { note: string }> {
  if (ref.feedId) {
    const f = await db.supplierFeed.findUnique({ where: { id: ref.feedId }, select: { url: true, format: true } });
    if (!f) return { note: "Η πηγή δεν υπάρχει πια." };
    const bytes = await feedBytes(f.url, { intent: "reuse" }).then((r) => r.bytes).catch(() => null);
    if (!bytes) return { note: f.format === "keyvoto" ? "Το Keyvoto δεν απάντησε τώρα και δεν έχουμε αποθηκευμένο αντίγραφο. Δοκίμασε ξανά σε λίγο." : "Δεν έχουμε αντίγραφο της πηγής και η διεύθυνσή της δεν απάντησε τώρα." };
    const p = await parseSource(bytes, f.url).catch(() => null);
    if (!p) return { note: "Η πηγή κατέβηκε, αλλά δεν διαβάζεται σαν λίστα προϊόντων." };
    const via: RawVia = f.format === "keyvoto" ? "pim" : f.format === "xml" ? "xml" : extVia(ref.name);
    return { src: { via, heads: p.headers, body: p.matrix.slice(1), total: p.counts.products } };
  }

  if (ref.draftId) {
    const d = await db.importDraft.findUnique({ where: { id: ref.draftId }, select: { fileName: true, fileData: true, state: true } });
    if (d && d.fileName === ref.name) {
      try {
        const sheets = dataSheets((await readWorkbook(new Uint8Array(d.fileData).buffer as ArrayBuffer, d.fileName)).sheets);
        const s = (d.state ?? {}) as Record<string, unknown>, sh = sheets[num(s.sheetIdx)] ?? sheets[0];
        if (!sh) return { note: "Το αρχείο δεν έχει φύλλο με δεδομένα." };
        const hr = num(s.headerRow), heads = (sh.matrix[hr] ?? []).map(String);
        const via = extVia(d.fileName);
        const more = sheets.length > 1 ? ` Το αρχείο έχει ${sheets.length} φύλλα· βλέπεις το «${sh.name}», αυτό που διαλέχτηκε στον οδηγό.` : "";
        const where = hr > 0 ? ` Οι επικεφαλίδες του είναι στη γραμμή ${hr + 1}: ό,τι είναι από πάνω τους δεν διαβάζεται.` : "";
        return { src: { via, heads, body: sh.matrix.slice(hr + 1), total: Math.max(0, sh.matrix.length - hr - 1), note: noteFor(via) + where + more } };
      } catch {
        return { note: "Το αρχείο δεν ανοίγει από εδώ. Άνοιξέ το στο Κέντρο εισαγωγής." };
      }
    }
  }

  if (ref.jobId) {
    const job = await db.importJob.findUnique({ where: { id: ref.jobId }, select: { fileName: true, rows: true } });
    const st = (job?.rows ?? {}) as { foreign?: { fields?: Record<string, unknown> }[] };
    if (job?.fileName === ref.name && Array.isArray(st.foreign) && st.foreign.length) {
      const head = [...new Set(st.foreign.slice(0, RAW_ROWS).flatMap((r) => Object.keys(r.fields ?? {})))];
      const body = st.foreign.slice(0, RAW_ROWS).map((r) => head.map((k) => String(r.fields?.[k] ?? "")));
      return { src: { via: extVia(job.fileName), heads: head, body, total: st.foreign.length, note: "Το πρωτότυπο αρχείο δεν φυλάσσεται μετά την εισαγωγή. Αυτά είναι όσα διαβάστηκαν από αυτό, με τα δικά μας ονόματα πεδίων." } };
    }
  }
  return { note: "Για αυτό το αρχείο δεν κρατήσαμε αντίγραφο, οπότε δεν γίνεται προεπισκόπηση. Ανέβασέ το ξανά στο Κέντρο εισαγωγής για να το δεις." };
}
