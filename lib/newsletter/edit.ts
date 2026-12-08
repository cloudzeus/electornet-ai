import type { Block, BlockType, ImageMeta } from "./core";
import { cleanStyle } from "./style";

/**
 * Επεξεργασία newsletter στη διαχείριση — καθαρή λογική, χωρίς βάση ή node-only imports (τη χρησιμοποιεί και ο client):
 * φόρμα ↔ blocks, έλεγχος συνδέσμων, εικόνων και ορίων, ώρα Ελλάδας, καταστάσεις σε λέξεις.
 */

export type CopyField = "subject" | "preheader" | "intro" | "cta";
/** Προτεινόμενα όρια χαρακτήρων (spec §4) — μετρητές στον editor, δεν μπλοκάρουν την αποθήκευση. */
export const LIMITS: Record<CopyField, number> = { subject: 60, preheader: 110, intro: 400, cta: 24 };
/** Σκληρά όρια: πάνω από αυτά η αποθήκευση απορρίπτεται. */
export const HARD = { title: 200, subject: 150, preheader: 200, intro: 2000, cta: 60, headline: 200, sub: 300, alt: 200, href: 2000 } as const;
export const MAX_PRODUCTS = 12;

export const NEWSLETTER_STATUS: Record<string, { label: string; tone: "neutral" | "info" | "good" | "warn" | "bad"; help: string }> = {
  draft: { label: "Πρόχειρο", tone: "neutral", help: "Επεξεργάζεται· δεν έχει σταλεί." },
  scheduled: { label: "Προγραμματισμένο", tone: "info", help: "Θα σταλεί αυτόματα στην ώρα του." },
  sending: { label: "Αποστέλλεται", tone: "info", help: "Στέλνεται σε πακέτα ανά λεπτό." },
  paused: { label: "Σε παύση", tone: "warn", help: "Η αποστολή σταμάτησε προσωρινά — δείτε τον λόγο." },
  sent: { label: "Στάλθηκε", tone: "good", help: "Ολοκληρώθηκε." },
  cancelled: { label: "Ακυρώθηκε", tone: "bad", help: "Δεν θα σταλεί (ή διακόπηκε)." },
};

/** Σύνδεσμος που επιτρέπεται σε κουμπί / εικόνα: http(s) με host, σχετικός του site «/…» (όχι «//»), mailto:. Αλλιώς null. */
export function safeHref(raw: string | null | undefined): string | null {
  const h = (raw ?? "").trim();
  if (!h || h.length > HARD.href) return null;
  if (h.startsWith("/")) return h.startsWith("//") || h.startsWith("/\\") ? null : h;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(h)) return h;
  if (/^https?:\/\//i.test(h)) {
    try { return new URL(h).hostname ? h : null; } catch { return null; }
  }
  return null;
}
/** Εικόνα: μόνο http(s) ή σχετική του site. */
const safeImage = (raw: string) => { const h = safeHref(raw); return h && !/^mailto:/i.test(h) ? h : null; };
/** Η εικόνα είναι ήδη JPG / PNG / GIF (ή έτοιμο αντίγραφο email). Τα άλλα (WebP, AVIF, SVG, HEIC) θέλουν μετατροπή. */
export const emailReady = (u: string) => /\.(jpe?g|png|gif)(\?|#|$)/i.test(u) || u.includes("/api/img/email?");

export const MAX_BLOCKS = 40;
/** Τα blocks με τη σειρά της παλέτας του designer, με το όνομα που βλέπει ο χρήστης. */
export const BLOCK_LABEL: Record<BlockType, string> = {
  heading: "Τίτλος", text: "Κείμενο", cta: "Κουμπί", hero: "Κεφαλίδα προσφοράς", products: "Προϊόντα", coupon: "Κουπόνι",
  image: "Εικόνα", split: "Εικόνα + κείμενο", divider: "Διαχωριστικό", spacer: "Κενό", ermis: "Ο Ερμής προτείνει",
};

/** Η φόρμα του editor: ελεύθερη λίστα ζωνών (blocks) μέσα στο επίσημο πλαίσιο του email. */
export type NewsletterForm = {
  title: string;
  subject: string;
  preheader: string;
  blocks: Block[];
  segmentId: string | null;
  /** Κοινό «Συνεργάτες (B2B)» αντί πελατών/συνδρομητών. */
  partners?: boolean;
};

const TYPES = new Set<string>(Object.keys(BLOCK_LABEL));
/** blocks της βάσης → φόρμα (άγνωστοι τύποι αγνοούνται). */
export function toForm(n: { title: string; subject: string; preheader: string; blocks: unknown; audience: unknown }): NewsletterForm {
  const blocks = (Array.isArray(n.blocks) ? n.blocks : []).filter((b): b is Block => !!b && typeof b === "object" && TYPES.has((b as { type?: string }).type ?? ""));
  const a = (n.audience && typeof n.audience === "object" ? n.audience : {}) as { segmentId?: unknown; partners?: unknown };
  return { title: n.title, subject: n.subject, preheader: n.preheader, blocks, segmentId: typeof a.segmentId === "string" && a.segmentId ? a.segmentId : null, partners: a.partners === true };
}

/** Φόρμα → blocks + κοινό (χωρίς έλεγχο — για την προεπισκόπηση· η αποθήκευση περνά από `sanitizeNewsletter`). */
export function fromForm(f: NewsletterForm): { blocks: Block[]; audience: { segmentId?: string; partners?: true } } {
  return { blocks: f.blocks, audience: f.partners ? { partners: true } : f.segmentId ? { segmentId: f.segmentId } : {} };
}

/** Τα προϊόντα όλων των ζωνών «Προϊόντα», χωρίς διπλά. */
export const productIdsOf = (blocks: Block[]) => [...new Set(blocks.flatMap((b) => (b.type === "products" ? b.ids : [])))];

/**
 * Για την προεπισκόπηση πριν από την αποθήκευση: ό,τι δεν περνά τον έλεγχο δεν σταματά την απόδοση — λάθος σύνδεσμος → «#»,
 * λάθος εικόνα → καμία, άγνωστα κλειδιά εμφάνισης πετιούνται, έως 12 προϊόντα ανά ζώνη και 40 ζώνες.
 */
export function previewBlocks(blocks: Block[]): Block[] {
  const img = (v: unknown) => { const h = typeof v === "string" ? safeImage(v) : null; return h ?? ""; };
  return (Array.isArray(blocks) ? blocks : []).slice(0, MAX_BLOCKS).filter((b) => b && TYPES.has(b.type)).map((b0) => {
    const b = { ...b0 } as Record<string, unknown>;
    if ("href" in b && (b.href || b.type !== "image")) b.href = safeHref(String(b.href ?? "")) ?? "#";
    if ("image" in b) b.image = img(b.image) || (b.type === "hero" ? null : "");
    if ("src" in b) b.src = img(b.src);
    if (Array.isArray(b.ids)) b.ids = (b.ids as unknown[]).filter((x) => typeof x === "string").slice(0, MAX_PRODUCTS);
    const style = cleanStyle(b.style);
    if (style?.bgImage && !safeImage(style.bgImage)) delete style.bgImage;
    if (style) b.style = style; else delete b.style;
    return b as unknown as Block;
  });
}

export type CleanNewsletter = { title: string; subject: string; preheader: string; blocks: Block[]; audience: { segmentId?: string; partners?: true } };

const meta = (m: unknown): ImageMeta | undefined => {
  if (!m || typeof m !== "object") return undefined;
  const o = m as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : 0);
  return typeof o.from === "string" && typeof o.to === "string" ? { from: o.from.slice(0, 10), to: o.to.slice(0, 10), w: n(o.w), h: n(o.h), kb: n(o.kb) } : undefined;
};

/**
 * Έλεγχος πριν από την αποθήκευση: υποχρεωτικά πεδία, σκληρά όρια, σύνδεσμοι (μόνο http(s), «/…», mailto:), εικόνες,
 * χρώματα (μόνο hex), έως 12 προϊόντα και 40 ζώνες. Τα προτεινόμενα όρια (60 / 110 / 400 / 24) δεν μπλοκάρουν.
 */
export function sanitizeNewsletter(f: NewsletterForm): { ok: true; value: CleanNewsletter } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const str = (v: unknown) => (typeof v === "string" ? v.replace(/\r\n/g, "\n") : "");
  const one = (v: unknown) => str(v).replace(/\s+/g, " ").trim();
  const over = (v: string, max: number, name: string) => { if (v.length > max) errors.push(`${name}: έως ${max} χαρακτήρες (τώρα ${v.length}).`); };

  const title = one(f.title), subject = one(f.subject), preheader = one(f.preheader);
  if (!title) errors.push("Δώστε εσωτερικό τίτλο.");
  if (!subject) errors.push("Δώστε θέμα.");
  over(title, HARD.title, "Τίτλος"); over(subject, HARD.subject, "Θέμα"); over(preheader, HARD.preheader, "Preheader");

  const raw = Array.isArray(f.blocks) ? f.blocks : [];
  if (raw.length > MAX_BLOCKS) errors.push(`Έως ${MAX_BLOCKS} ζώνες.`);
  const blocks: Block[] = [];
  raw.slice(0, MAX_BLOCKS).forEach((b0, i) => {
    const b = (b0 && typeof b0 === "object" ? b0 : {}) as Record<string, unknown>;
    const type = String(b.type ?? "") as BlockType;
    if (!TYPES.has(type)) return;
    const name = `${BLOCK_LABEL[type]} (ζώνη ${i + 1})`;
    const link = (v: unknown, need: boolean) => {
      const s = one(v);
      if (!s && !need) return "";
      const h = safeHref(s);
      if (!h) errors.push(`${name}: ο σύνδεσμος πρέπει να είναι σελίδα του site (/…), https://… ή mailto:.`);
      return h ?? "";
    };
    const image = (v: unknown, need: boolean, what = "εικόνα") => {
      const s = one(v);
      if (!s) { if (need) errors.push(`${name}: διαλέξτε ${what}.`); return ""; }
      const h = safeImage(s);
      if (!h) errors.push(`${name}: η ${what} πρέπει να είναι από τη βιβλιοθήκη ή https://….`);
      return h ?? "";
    };
    const txt = (v: unknown, max: number, label: string, need = false) => { const s = one(v); over(s, max, `${name} · ${label}`); if (need && !s) errors.push(`${name}: συμπληρώστε ${label.toLowerCase()}.`); return s; };
    const style = cleanStyle(b.style);
    if (style?.bgImage) { const h = safeImage(style.bgImage); if (!h) { errors.push(`${name}: η εικόνα φόντου πρέπει να είναι από τη βιβλιοθήκη ή https://….`); delete style.bgImage; } else style.bgImage = h; }
    const st = style ? { style } : {};
    switch (type) {
      case "hero": {
        const img = image(b.image, false);
        blocks.push({ type, image: img || null, alt: txt(b.alt, HARD.alt, "Περιγραφή εικόνας"), href: link(b.href, true), headline: txt(b.headline, HARD.headline, "Τίτλο", true), sub: txt(b.sub, HARD.sub, "Υπότιτλος"), ...(img && meta(b.meta) ? { meta: meta(b.meta) } : {}), ...st });
        break;
      }
      case "heading": blocks.push({ type, text: txt(b.text, HARD.headline, "Κείμενο", true), ...st }); break;
      case "text": { const body = str(b.body).trim(); over(body, HARD.intro, `${name} · Κείμενο`); if (!body) errors.push(`${name}: γράψτε κείμενο ή αφαιρέστε τη ζώνη.`); blocks.push({ type, body, ...st }); break; }
      case "cta": blocks.push({ type, label: txt(b.label, HARD.cta, "Κείμενο κουμπιού", true), href: link(b.href, true), ...st }); break;
      case "products": {
        const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).filter((x): x is string => typeof x === "string" && !!x))];
        const cols = b.cols === 1 || b.cols === 3 ? b.cols : undefined;
        const cta = txt(b.cta, 30, "Κουμπί κάρτας");
        blocks.push({ type, ids, ...(cols ? { cols } : {}), ...(cta ? { cta } : {}), ...st });
        break;
      }
      case "image": { const href = link(b.href, false); const src = image(b.src, true); blocks.push({ type, src, alt: txt(b.alt, HARD.alt, "Περιγραφή εικόνας"), ...(href ? { href } : {}), ...(meta(b.meta) ? { meta: meta(b.meta) } : {}), ...st }); break; }
      case "split": {
        const label = txt(b.label, HARD.cta, "Κείμενο κουμπιού");
        blocks.push({ type, image: image(b.image, true), alt: txt(b.alt, HARD.alt, "Περιγραφή εικόνας"), title: txt(b.title, HARD.headline, "Τίτλο", true), body: (() => { const s = str(b.body).trim(); over(s, HARD.sub * 2, `${name} · Κείμενο`); return s; })(), label, href: link(b.href, true), side: b.side === "right" ? "right" : "left", ...(meta(b.meta) ? { meta: meta(b.meta) } : {}), ...st });
        break;
      }
      case "coupon": blocks.push({ type, code: txt(b.code, 40, "Κωδικό", true), text: txt(b.text, HARD.sub, "Κείμενο"), until: txt(b.until, 40, "Ισχύει έως"), ...st }); break;
      case "divider": blocks.push({ type, ...st }); break;
      case "spacer": { const h = typeof b.h === "number" && Number.isFinite(b.h) ? Math.max(8, Math.min(120, Math.round(b.h / 4) * 4)) : 24; blocks.push({ type, h, ...st }); break; }
      case "ermis": blocks.push({ type, quote: txt(b.quote, 400, "Τι λέει ο Ερμής", true), ...st }); break;
    }
  });
  if (productIdsOf(blocks).length > MAX_PRODUCTS) errors.push(`Έως ${MAX_PRODUCTS} προϊόντα σε όλο το newsletter.`);
  if (!blocks.length) errors.push("Προσθέστε τουλάχιστον μία ζώνη.");
  const segmentId = typeof f.segmentId === "string" && f.segmentId.trim() ? f.segmentId.trim() : null;

  if (errors.length) return { ok: false, errors: [...new Set(errors)] };
  return { ok: true, value: { title, subject, preheader, blocks, audience: f.partners === true ? { partners: true } : segmentId ? { segmentId } : {} } };
}

// ---- ώρα Ελλάδας ----

const TZ = "Europe/Athens";
const partsFmt = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const parts = (d: Date) => Object.fromEntries(partsFmt.formatToParts(d).map((p) => [p.type, p.value])) as Record<string, string>;
/** Διαφορά ώρας Ελλάδας − UTC (ms) τη στιγμή t. */
const offset = (t: number) => { const p = parts(new Date(t)); return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(t / 60_000) * 60_000; };

/** Τιμή του `<input type="datetime-local">` (yyyy-mm-ddThh:mm) ως ώρα Ελλάδας ↔ Date. */
export const athensLocal = {
  toDate(s: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(s ?? "");
    if (!m) return null;
    const guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    let t = guess - offset(guess);
    t = guess - offset(t);
    return new Date(t);
  },
  fromDate(d: Date): string {
    const p = parts(d);
    return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
  },
};

/** 22:00–08:00 ώρα Ελλάδας. */
export function isNight(d: Date): boolean {
  const h = Number(parts(d).hour);
  return h >= 22 || h < 8;
}

export const CONTENT_CHANGED = "Το περιεχόμενο άλλαξε πριν την αποστολή· κάνε «Αντίγραφο», έλεγξε και ξαναδοκίμασε";

type ResumeInput = { status: string; started: boolean; queued: number; contentHash: string; testHash: string | null; blocks: unknown };

/**
 * Γιατί δεν επιτρέπεται «Συνέχεια» (ή null): μόνο σε παύση· μετά την έναρξη αν μένουν παραλήπτες στην ουρά.
 * Πριν την έναρξη (θα ξαναγίνουν οι έλεγχοι έναρξης) μόνο αν το περιεχόμενο είναι ακόμη αυτό της δοκιμής
 * (`contentHash` = `testHash`) και κανένα block προϊόντων δεν άδειασε — αλλιώς θα έφευγε κάτι που δεν δοκιμάστηκε.
 */
export function resumeBlock(n: ResumeInput): string | null {
  if (n.status !== "paused") return "Συνεχίζεται μόνο newsletter σε παύση.";
  if (n.started) return n.queued > 0 ? null : "Δεν έμεινε κανένας παραλήπτης στην ουρά — δεν υπάρχει κάτι να συνεχιστεί.";
  const blocks = (Array.isArray(n.blocks) ? n.blocks : []) as { type?: unknown; ids?: unknown }[];
  const emptyProducts = blocks.some((b) => b?.type === "products" && (!Array.isArray(b.ids) || !b.ids.length));
  return !n.testHash || n.contentHash !== n.testHash || emptyProducts ? CONTENT_CHANGED : null;
}

export const canResume = (n: ResumeInput): boolean => resumeBlock(n) === null;

/** Emails σε κείμενο (π.χ. ιστορικό) → «m•••@domain» — η σελίδα δεν δείχνει προσωπικά στοιχεία. */
export function maskEmails(text: string): string {
  return text.replace(/([^\s@<>(),;:"']+)@([^\s@<>(),;:"']+\.[^\s@<>(),;:"'.]+)/g, (_, user: string, domain: string) => `${user[0]}•••@${domain}`);
}
