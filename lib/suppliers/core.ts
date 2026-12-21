/**
 * Κανόνες της «Διαχείρισης Προμηθειών» χωρίς βάση: καταστάσεις, ποιος έχει σειρά, πότε φεύγει υπενθύμιση, ποιο αρχείο
 * δεχόμαστε. Τρέχουν και στον browser (ίδιες ετικέτες παντού). Οι ημέρες είναι κείμενα «2026-12-16» ώρας Αθήνας.
 */
export const STATUSES = ["draft", "sent", "opened", "submitted", "needs-fix", "done", "cancelled"] as const;
export type SupplierStatus = (typeof STATUSES)[number];

export const STATUS_LABEL: Record<string, string> = {
  draft: "Δεν στάλθηκε", sent: "Δεν το άνοιξε", opened: "Το άνοιξε, δεν έστειλε", submitted: "Έστειλε",
  "needs-fix": "Ζητήσαμε διόρθωση", done: "Ολοκληρώθηκε", cancelled: "Ακυρώθηκε",
};
export const OPEN = ["draft", "sent", "opened", "submitted", "needs-fix"];
/** Ο προμηθευτής μπορεί ακόμη να ανεβάσει, να σβήσει και να υποβάλει. */
export const CAN_UPLOAD = ["sent", "opened", "needs-fix"];
/** Τι ζητήσαμε να διορθωθεί: το πρώτο δικό μας μήνυμα από τη στιγμή που το ζητήσαμε, όχι ό,τι γράψαμε αργότερα. `messages` με χρονολογική σειρά. */
export const fixText = (status: string, askedAt: Date | null, messages: { fromSupplier: boolean; createdAt: Date; text: string }[]) =>
  (status === "needs-fix" && askedAt ? messages.find((m) => !m.fromSupplier && m.createdAt >= askedAt)?.text : null) ?? null;
export const turnOf = (status: string): "us" | "supplier" | "none" => (["draft", "submitted"].includes(status) ? "us" : CAN_UPLOAD.includes(status) ? "supplier" : "none");

/** «new»: προϊόντα που δεν έχουμε ακόμη, για τα καταστήματα και το eshop */
export const KINDS = ["prices", "photos", "content", "new"] as const;
export type NeedKind = (typeof KINDS)[number];
export interface Need { kind: NeedKind; count?: number }
export const KIND_LABEL: Record<NeedKind, string> = { prices: "Τιμοκατάλογος", photos: "Φωτογραφίες", content: "Περιγραφές και χαρακτηριστικά", new: "Νέα προϊόντα" };
/** Έχει χονδρικές μέσα: το ανοίγει μόνο όποιος βλέπει χονδρικές τιμές, και το στέλνει όποιος στέλνει τιμές. */
export const hasPrices = (kind: string) => kind === "prices" || kind === "new";
export const SENDS_LABEL: Record<string, string> = { all: "Όλα", prices: "Τιμές", photos: "Φωτογραφίες και κείμενα" };

/** κάθε πότε αλλάζει το XML του προμηθευτή */
export const EVERY: Record<string, string> = { day: "Κάθε ημέρα", week: "Κάθε εβδομάδα", month: "Κάθε μήνα", rare: "Πιο σπάνια" };
/** «8 προϊόντα» / «1 προϊόν» */
export const products = (n: number) => `${n.toLocaleString("el-GR")} ${n === 1 ? "προϊόν" : "προϊόντα"}`;
export const photosText = (n: number) => `${n.toLocaleString("el-GR")} ${n === 1 ? "φωτογραφία" : "φωτογραφίες"}`;

/** Γιατί δεν μπήκε μια φωτογραφία. Το διαβάζει ο προμηθευτής. */
export const PHOTO_NO = ["Έχει λόγια ή λογότυπα πάνω", "Είναι μικρή ή θολή", "Δεν είναι αυτό το προϊόν", "Την έχουμε ήδη"];

/** Μία πρόταση ανά ανάγκη, στα λόγια του προμηθευτή. */
export function needText(n: Need): string {
  if (n.kind === "prices") return n.count ? `Τιμές και διαθεσιμότητα για ${products(n.count)} σας` : "Τιμές και διαθεσιμότητα για τα προϊόντα σας";
  if (n.kind === "photos") return n.count ? `Καθαρές φωτογραφίες για ${products(n.count)} που έχουν λίγες ή μικρές` : "Καθαρές φωτογραφίες των προϊόντων σας";
  if (n.kind === "new") return "Νέα προϊόντα σας που δεν έχουμε ακόμη";
  return n.count ? `Περιγραφή ή χαρακτηριστικά για ${products(n.count)} που έχουν ελλιπή` : "Περιγραφές και χαρακτηριστικά των προϊόντων σας";
}

/** `badPhotos` / `badText`: σε πόσα προϊόντα λείπει έστω ένα από τα δύο μεγέθη — αυτά ζητάμε, και αυτά μετρά ο πίνακας στη σελίδα του προμηθευτή. */
export interface Gaps { products: number; fewPhotos: number; smallPhotos: number; weakText: number; fewSpecs: number; badPhotos?: number; badText?: number }
/** Ό,τι δεν λείπει από τον προμηθευτή δεν του το ζητάμε. Χωρίς μέτρηση (gaps = null) και για τα νέα προϊόντα ζητάμε χωρίς αριθμό. */
export function needsFor(kinds: NeedKind[], g: Gaps | null): Need[] {
  if (!g) return kinds.map((kind) => ({ kind }));
  const count = { prices: g.products, photos: g.badPhotos ?? Math.max(g.fewPhotos, g.smallPhotos), content: g.badText ?? Math.max(g.weakText, g.fewSpecs) };
  return kinds.flatMap((kind): Need[] => (kind === "new" ? [{ kind }] : count[kind] > 0 ? [{ kind, count: count[kind] }] : []));
}

/** Μία γραμμή του καταλόγου του προμηθευτή: τι έχουμε σήμερα. Τα όρια είναι ίδια με του `supplierGaps`, ώστε ο πίνακας και τα σύνολα να λένε το ίδιο. */
export interface ItemLine { code: string; title: string; brand: string | null; barcode: string | null; photos: number; /** μεγαλύτερη πλευρά της μεγαλύτερης φωτογραφίας, 0 όταν δεν ξέρουμε */ side: number; specs: number; /** μήκος περιγραφής σε χαρακτήρες */ text: number }
/** Η τιμή χονδρικής λείπει πρακτικά παντού (δεν την κρατάμε), άρα δεν γίνεται στήλη: τη ζητάμε μία φορά για όλα. */
export const MISS_LABEL = { photos: "Φωτογραφίες", text: "Περιγραφή", specs: "Χαρακτηριστικά" } as const;
export type Miss = keyof typeof MISS_LABEL;
/** Τι λείπει από ένα προϊόν. Φωτογραφίες: λιγότερες από 3 ή μικρές· περιγραφή: κάτω από 120 χαρακτήρες· χαρακτηριστικά: κάτω από 5. */
export const itemMisses = (l: ItemLine): Record<Miss, boolean> => ({ photos: l.photos < 3 || (l.side > 0 && l.side < 800), text: l.text < 120, specs: l.specs < 5 });
export const missCount = (l: ItemLine) => Object.values(itemMisses(l)).filter(Boolean).length;

export const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
/** Το πεδίο email του SoftOne συχνά έχει δύο διευθύνσεις ή και σημειώσεις. */
export const parseEmails = (raw: string | null | undefined): string[] => [...new Set((raw ?? "").toLowerCase().split(/[\s;,/|<>()]+/).filter((x) => EMAIL_RE.test(x)))];

export function nextNumber(existing: string[], year: number): string {
  const max = existing.reduce((m, n) => { const x = /^ΑΠ-(\d{4})-(\d+)$/.exec(n); return x && Number(x[1]) === year ? Math.max(m, Number(x[2])) : m; }, 0);
  return `ΑΠ-${year}-${String(max + 1).padStart(3, "0")}`;
}

// ---------- Ημέρες ----------
export const dayOf = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" });
const utc = (day: string) => new Date(`${day}T12:00:00Z`);
export const addDays = (day: string, n: number) => { const d = utc(day); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5);

/** Ορθόδοξο Πάσχα (Meeus, ιουλιανό + 13 ημέρες· ισχύει έως το 2099). */
function easter(year: number): string {
  const d = (19 * (year % 19) + 15) % 30, e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
  const n = d + e + 114;
  return addDays(`${year}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`, 13);
}
const FIXED = ["01-01", "01-06", "03-25", "05-01", "08-15", "10-28", "12-25", "12-26"];
export function isWorkingDay(day: string): boolean {
  const w = utc(day).getUTCDay();
  if (w === 0 || w === 6 || FIXED.includes(day.slice(5))) return false;
  return ![-48, -2, 1, 50].includes(daysBetween(easter(Number(day.slice(0, 4))), day)); // Καθαρά Δευτέρα, Μ. Παρασκευή, Δευτέρα του Πάσχα, Αγ. Πνεύματος
}
const onWorkingDay = (day: string) => { let d = day; while (!isWorkingDay(d)) d = addDays(d, 1); return d; };
export const addWorkingDays = (day: string, n: number) => { let d = day; for (let i = 0; i < n; i++) d = onWorkingDay(addDays(d, 1)); return d; };

// ---------- Υπενθυμίσεις ----------
export const REMINDER_HOUR: [number, number] = [9, 30];
const GAP_DAYS = 2;
/** `askedDay`: πότε πέρασε τελευταία φορά η σειρά στον προμηθευτή (αποστολή ή διόρθωση). `autoReminders`: πόσα ραντεβού έχουν περάσει. */
export interface ReminderState { status: string; remindersOn: boolean; dueDay: string; askedDay: string | null; autoReminders: number; lastReminderDay: string | null; uploadedSinceAsk: boolean }

/** 3 ημέρες πριν, την ημέρα, 3 μετά — σε εργάσιμη, και όχι μέσα σε 48 ώρες από το αίτημα. */
function slots(s: ReminderState): string[] {
  const all = [...new Set([-3, 0, 3].map((n) => onWorkingDay(addDays(s.dueDay, n))))];
  return s.askedDay ? all.filter((d) => daysBetween(s.askedDay!, d) >= GAP_DAYS) : all;
}
const waits = (s: ReminderState) => CAN_UPLOAD.includes(s.status) && !s.uploadedSinceAsk;

/** Φεύγει υπενθύμιση σήμερα; Ναι → πόσα ραντεβού μετράμε ως περασμένα (αν χάθηκε κάποιο, φεύγει μία, όχι δύο). */
export function reminderDue(s: ReminderState, today: string): number | null {
  if (!s.remindersOn || !waits(s) || !isWorkingDay(today)) return null;
  if (s.lastReminderDay && daysBetween(s.lastReminderDay, today) < GAP_DAYS) return null;
  const passed = slots(s).filter((d) => d <= today).length;
  return passed > s.autoReminders ? passed : null;
}

/** Η επόμενη ημέρα που θα φύγει μόνη της, ή null αν δεν μένει καμία. */
export function nextReminder(s: ReminderState, today: string): string | null {
  const last = slots(s).at(-1);
  for (let d = addDays(today, 1); last && d <= addDays(last, 7); d = addDays(d, 1)) if (reminderDue(s, d) != null) return d;
  return null;
}

/** Τρεις υπενθυμίσεις χωρίς απάντηση: η σειρά περνά σε εμάς, με τηλέφωνο. */
export const needsCall = (s: ReminderState, today: string) => waits(s) && s.remindersOn && s.autoReminders > 0 && s.autoReminders >= slots(s).length && !!s.lastReminderDay && s.lastReminderDay < today;

// ---------- Παραλήπτες ----------
export function recipientsFor<T extends { sends: string; active: boolean }>(contacts: T[], kinds: string[]): T[] {
  const live = contacts.filter((c) => c.active);
  const hit = live.filter((c) => c.sends === "all" || kinds.some((k) => hasPrices(k) === (c.sends === "prices")));
  return hit.length ? hit : live;
}

// ---------- Αρχεία ----------
export const FILE_MB = 15, REQUEST_MB = 40;
const ZIP = [0x50, 0x4b], OLE = [0xd0, 0xcf, 0x11, 0xe0];
const TYPES: Record<string, { mime: string; magic?: number[]; text?: boolean }> = {
  xlsx: { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: ZIP },
  xls: { mime: "application/vnd.ms-excel", magic: OLE },
  csv: { mime: "text/csv", text: true },
  xml: { mime: "application/xml", text: true },
  pdf: { mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46] },
  zip: { mime: "application/zip", magic: ZIP },
  jpg: { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  png: { mime: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] },
  webp: { mime: "image/webp", magic: [0x52, 0x49, 0x46, 0x46] },
};
export const ACCEPT = Object.keys(TYPES).map((x) => `.${x}`).join(",");
export const TYPES_TEXT = "Excel, CSV, XML, PDF, ZIP, JPG, PNG ή WebP";

export function checkFile(name: string, data: Uint8Array, usedBytes: number): { ok: true; ext: string; mime: string } | { ok: false; error: string } {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? "";
  const t = TYPES[ext];
  if (!t) return { ok: false, error: `Δεν δεχόμαστε αρχεία .${ext || "χωρίς κατάληξη"}. Στείλτε ${TYPES_TEXT}.` };
  if (!data.length) return { ok: false, error: "Το αρχείο είναι άδειο." };
  if (data.length > FILE_MB * 1024 * 1024) return { ok: false, error: `Το αρχείο ξεπερνά τα ${FILE_MB} MB. Βάλτε το σε κοινό φάκελο και στείλτε μας τον σύνδεσμο.` };
  if (usedBytes + data.length > REQUEST_MB * 1024 * 1024) return { ok: false, error: `Μαζί με τα προηγούμενα ξεπερνάτε τα ${REQUEST_MB} MB. Για τα υπόλοιπα στείλτε μας σύνδεσμο.` };
  // αρχείο κειμένου δεν έχει μηδενικά στην αρχή του (εκτός από UTF-16, όπως το «Κείμενο Unicode» του Excel)
  const good = t.magic ? t.magic.every((b, i) => data[i] === b) : (data[0] === 0xff && data[1] === 0xfe) || !data.subarray(0, 512).includes(0);
  return good ? { ok: true, ext, mime: t.mime } : { ok: false, error: `Το περιεχόμενο δεν είναι αρχείο .${ext}. Ανοίξτε το και αποθηκεύστε το ξανά σε αυτή τη μορφή.` };
}

export const mb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024)).toLocaleString("el-GR")} KB` : `${(n / 1024 / 1024).toLocaleString("el-GR", { maximumFractionDigits: 1 })} MB`);
