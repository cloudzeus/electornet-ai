import "server-only";
import { fetchPublicBytes } from "@/lib/net/safe-fetch";
import { FILE_MB } from "./core";
import { scope, GONE, type Who } from "./portal";
import { db } from "@/lib/db";
import { startTrial, type Started } from "./trials";
import { sniff } from "./xml";

/**
 * Σύνδεσμος που έδωσε ο προμηθευτής → η ίδια δοκιμή με το αρχείο. Η λήψη γίνεται μόνο με το `fetchPublicBytes`, ποτέ με το
 * `downloadFeed` του XML μας: εκείνο ανοίγει το Keyvoto με τα δικά μας στοιχεία.
 */
const SECONDS = 45, PER_HOUR = 20;
const tries = new Map<string, number[]>(); // shortcut: μνήμη ενός server· με δεύτερο instance το όριο γίνεται διπλό
function tooMany(key: string) {
  const now = Date.now(), recent = (tries.get(key) ?? []).filter((t) => now - t < 3600_000);
  if (tries.size > 500) tries.clear();
  tries.set(key, [...recent, now]);
  return recent.length >= PER_HOUR;
}

/** Τι πήγε στραβά, με λόγια που λένε και τι να κάνει. */
export function fetchProblem(message: string): string {
  if (/απάντησε 40[13]\b/.test(message)) return "Η διεύθυνση ζητά κωδικό ή δεν μας επιτρέπει να τη διαβάσουμε. Ανεβάστε το ίδιο το αρχείο XML.";
  if (/απάντησε 4(04|10)\b/.test(message)) return "Δεν υπάρχει τίποτα σε αυτή τη διεύθυνση. Αντιγράψτε την ξανά από τον browser.";
  if (/απάντησε 429\b/.test(message)) return "Ο server σας λέει ότι τον ρωτήσαμε πολλές φορές. Δοκιμάστε ξανά σε μία ώρα.";
  if (/απάντησε 5\d\d\b/.test(message)) return "Ο server σας δεν απαντά σωστά αυτή τη στιγμή. Δοκιμάστε ξανά σε λίγο.";
  if (/\bMB\b/.test(message)) return `Το αρχείο ξεπερνά τα ${FILE_MB} MB. Στείλτε μόνο τα προϊόντα που αφορούν την Euronics.`;
  if (/κωδικούς/.test(message)) return "Η διεύθυνση έχει μέσα όνομα και κωδικό. Ανεβάστε το ίδιο το αρχείο XML.";
  if (/timeout|aborted/i.test(message)) return `Δεν απάντησε μέσα σε ${SECONDS} δευτερόλεπτα. Δοκιμάστε ξανά ή ανεβάστε το αρχείο.`;
  return /[α-ωά-ώ]/i.test(message) ? message : "Δεν άνοιξε από το σύστημά μας. Δοκιμάστε τη διεύθυνση σε ανώνυμο παράθυρο.";
}

/** `plain`: δεν είναι αρχείο με προϊόντα (κοινός φάκελος, σελίδα)· μπορεί να μας σταλεί ως απλός σύνδεσμος. */
export async function startFromLink(u: Who, f: { requestId: string; kind: string; url: string }): Promise<Started> {
  if (!(await db.supplierRequest.findFirst({ where: scope(u, f.requestId), select: { id: true } }))) return GONE;
  const url = f.url.trim();
  if (!/^https?:\/\/\S+$/i.test(url) || url.length > 1000) return { ok: false, error: "Γράψτε ολόκληρη τη διεύθυνση, με το https:// στην αρχή." };
  if (tooMany(f.requestId)) return { ok: false, error: "Δοκιμάσατε πολλές διευθύνσεις μέσα στην τελευταία ώρα. Δοκιμάστε ξανά σε λίγο." };
  let got: Awaited<ReturnType<typeof fetchPublicBytes>>;
  try { got = await fetchPublicBytes(url, { max: FILE_MB * 1024 * 1024, accept: "application/xml,text/xml,*/*;q=0.8", timeoutMs: SECONDS * 1000 }); }
  catch (e) { return { ok: false, error: fetchProblem((e as Error).message), plain: true }; }
  const what = sniff(got.bytes, got.mime);
  if (what === "html") return { ok: false, plain: true, error: "Ανοίγει σελίδα και όχι αρχείο. Αν είναι κοινός φάκελος, στείλτε τον ως σύνδεσμο." };
  if (!what) return { ok: false, plain: true, error: "Δεν είναι XML, Excel ή CSV, οπότε δεν μπορούμε να το ελέγξουμε." };
  // στο όνομα μόνο ο server: η υπόλοιπη διεύθυνση μπορεί να έχει κλειδί
  return startTrial(u, { requestId: f.requestId, kind: f.kind, name: `${new URL(url).hostname}.${what}`, data: new Uint8Array(got.bytes), url });
}
