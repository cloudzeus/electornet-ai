import { bannerDesignIssue, normalizeBannerDesign, type BannerDesign } from "./banner-design";
import type { StickerParams } from "@/lib/stickers/model";

/**
 * Banner Wizard: αντιγραφή της διανομής banners μιας παλιάς καμπάνιας σε νέα και αλλαγή των εικαστικών της.
 * Καθαρό αρχείο (χωρίς βάση): το μοιράζονται ο server, το παράθυρο του wizard και τα tests.
 */
export type VisualKind = "sticker" | "bgImage" | "logo" | "bgColor";
export const VISUAL_KINDS: VisualKind[] = ["sticker", "bgImage", "logo", "bgColor"];
export const VISUAL_LABEL: Record<VisualKind, string> = { sticker: "Sticker", bgImage: "Εικόνα φόντου", logo: "Σήμα καμπάνιας", bgColor: "Χρώμα φόντου" };
/** Ένα εικαστικό που εμφανίζεται σε `count` banners. */
export interface SharedVisual { kind: VisualKind; value: string; count: number }
/** «Όπου το εικαστικό είναι `from`, βάλε `to`» (null = αφαίρεση· το χρώμα φόντου δεν αφαιρείται). */
export interface VisualSwap { kind: VisualKind; from: string; to: string | null }

/** Η τιμή ενός εικαστικού σε ένα σχέδιο (null = δεν έχει). */
export const visualOf = (d: BannerDesign, k: VisualKind) => (k === "sticker" ? d.stickerKey : k === "bgImage" ? d.bg.image : k === "logo" ? d.logo : d.bg.color);
const read = visualOf;
/** Οι επιλογές του βήματος «Εικαστικά» (κλειδί «είδος|παλιά τιμή» → νέα τιμή, null = αφαίρεση) ως λίστα αλλαγών. */
export const swapList = (swaps: Record<string, string | null>): VisualSwap[] =>
  Object.entries(swaps).map(([k, to]) => { const i = k.indexOf("|"); return { kind: k.slice(0, i) as VisualKind, from: k.slice(i + 1), to }; }).filter((s) => s.to !== s.from);
const write = (d: BannerDesign, k: VisualKind, v: string | null): BannerDesign =>
  k === "sticker" ? { ...d, stickerKey: v } : k === "bgImage" ? { ...d, bg: { ...d.bg, image: v } } : k === "logo" ? { ...d, logo: v } : v ? { ...d, bg: { ...d.bg, color: v } } : d;

/** Τα εικαστικά των banners, ένα ανά διαφορετική τιμή, με το σε πόσα banners υπάρχει (πρώτα τα stickers, μετά τα πιο συχνά). */
export function sharedVisuals(designs: (BannerDesign | null)[]): SharedVisual[] {
  const out = new Map<string, SharedVisual>();
  for (const d of designs) {
    if (!d) continue;
    for (const kind of VISUAL_KINDS) {
      const value = read(d, kind);
      if (value) out.set(`${kind}|${value}`, { kind, value, count: (out.get(`${kind}|${value}`)?.count ?? 0) + 1 });
    }
  }
  return [...out.values()].sort((a, b) => VISUAL_KINDS.indexOf(a.kind) - VISUAL_KINDS.indexOf(b.kind) || b.count - a.count);
}

/** Εφαρμογή των αλλαγών σε ένα σχέδιο. Κάθε αλλαγή κοιτά την αρχική τιμή, ώστε Α→Β και Β→Γ να μη γίνουν Α→Γ. */
export function swapVisuals(d: BannerDesign, swaps: VisualSwap[]): BannerDesign {
  return swaps.reduce((x, s) => (read(d, s.kind) === s.from && s.to !== s.from ? write(x, s.kind, s.to) : x), d);
}

/** Χρονιές (20xx) παλαιότερες από τη χρονιά της καμπάνιας μέσα σε κείμενα που βλέπει ο πελάτης. */
export function staleYears(texts: (string | null | undefined)[], year: number): string[] {
  return [...new Set(texts.flatMap((t) => t?.match(/\b20\d{2}\b/g) ?? []))].filter((y) => Number(y) < year);
}

export interface WizardBanner { id: string; slot: string; title: string; image: string | null; imageMobile: string | null; alt: string | null; href: string | null; promotionId: string | null; landingId: string | null; status: "draft" | "active" | "paused" | "archived"; startsAt: string | null; endsAt: string | null; priority: number; categories: string[]; design: BannerDesign | null }

/** Τα κείμενα ενός σχεδιασμένου banner που βλέπει ο πελάτης, με το όριο χαρακτήρων τους. */
export const BANNER_TEXTS = [["kicker", "Μικρός τίτλος", 40], ["title", "Τίτλος", 80], ["body", "Κείμενο", 160], ["cta", "Κουμπί", 30]] as const;
const phrase = (find: string) => new RegExp(find.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "giu");
/** Όλα τα λεκτικά ενός banner: τα κείμενα του σχεδίου, η περιγραφή για αναγνώστες οθόνης και το εσωτερικό όνομα. */
const textsOf = (b: Pick<WizardBanner, "design" | "alt" | "title">) => [...(b.design ? BANNER_TEXTS.map(([k]) => b.design![k]) : []), b.alt ?? "", b.title];
/** Σε πόσα σημεία των λεκτικών ενός banner υπάρχει η φράση (χωρίς διάκριση πεζών / κεφαλαίων). */
export function countTexts(b: Pick<WizardBanner, "design" | "alt" | "title">, find: string): number {
  if (!find.trim()) return 0;
  return textsOf(b).reduce((n, t) => n + (t.match(phrase(find))?.length ?? 0), 0);
}
/** Αντικατάσταση μιας φράσης σε όλα τα λεκτικά ενός banner· κάθε κείμενο κόβεται στο όριό του. */
export function replaceTexts<T extends Pick<WizardBanner, "design" | "alt" | "title">>(b: T, find: string, put: string): T {
  if (!countTexts(b, find)) return b;
  const re = phrase(find), sw = (t: string, max: number) => t.replace(re, () => put).replace(/\s{2,}/g, " ").trim().slice(0, max);
  const design = b.design ? { ...b.design, ...Object.fromEntries(BANNER_TEXTS.map(([k, , max]) => [k, sw(b.design![k], max)])) } : b.design;
  return { ...b, design, alt: b.alt ? sw(b.alt, 300) || null : b.alt, title: sw(b.title, 120) || b.title };
}

/** Τι λείπει από ένα banner για να είναι έτοιμο (κενό = έτοιμο). */
export function bannerTodo(b: Pick<WizardBanner, "design" | "image" | "promotionId" | "alt" | "href" | "landingId">, year: number): string[] {
  const g = b.design;
  const issue = g ? bannerDesignIssue(g, b.promotionId) : b.image ? null : "Διάλεξε εικόνα.";
  const old = staleYears(g ? [g.kicker, g.title, g.body, g.cta, b.alt] : [b.alt], year);
  // κουμπί χωρίς προορισμό: ο πελάτης το πατά και δεν πηγαίνει πουθενά
  const dead = g?.cta && !b.href && !b.landingId ? `Το κουμπί «${g.cta}» δεν οδηγεί πουθενά: βάλε σύνδεσμο ή landing page.` : null;
  return [...(issue ? [issue] : []), ...(dead ? [dead] : []), ...(old.length ? [`Τα κείμενα γράφουν ακόμη «${old.join("», «")}».`] : [])];
}

type CopySource = { slot: string; title: string; image: string | null; imageMobile: string | null; alt: string | null; href: string | null; landingId: string | null; priority: number; design: unknown };
/**
 * Το αντίγραφο ενός banner για τη νέα καμπάνια: ίδια ζώνη και εμφάνιση, πάντα πρόχειρο και χωρίς ημερομηνίες.
 * Η προσφορά και η landing της παλιάς καμπάνιας δεν ακολουθούν (ο σύνδεσμος προς την παλιά landing σβήνεται)·
 * `promotionId` = η μοναδική προσφορά της νέας καμπάνιας, αν έχει ακριβώς μία.
 */
export function bannerCopy(src: CopySource, promotionId: string | null) {
  return { slot: src.slot, title: src.title, image: src.image, imageMobile: src.imageMobile, alt: src.alt, href: src.landingId ? null : src.href, promotionId, landingId: null, status: "draft" as const, startsAt: null, endsAt: null, priority: src.priority, design: normalizeBannerDesign(src.design) };
}

/** Πού ανήκουν τα banners του wizard: σε μια προσφορά (CMP-…) ή σε έναν φάκελο-καμπάνια (KAM-…). */
export type WizardScope = { kind: "campaign" | "promotion"; id: string };
export const SCOPE_LABEL = { campaign: "Καμπάνια", promotion: "Προσφορά" } as const;
/** Μια σελίδα του site που μπορεί να είναι προορισμός ενός banner. */
export interface LinkPage { href: string; label: string; kind: "Σελίδα" | "Κατηγορία" | "Landing page" | "Μάρκα" | "Κατάστημα" | "Υπηρεσία" | "Οδηγός" | "Νέο" | "Προϊόν" }
/** Οι βασικές σελίδες του καταστήματος (πρώτο επίπεδο)· οι κατηγορίες και οι landing pages διαβάζονται από τη βάση. */
export const SITE_PAGES: LinkPage[] = ([["/", "Αρχική"], ["/prosfores", "Προσφορές"], ["/proionta", "Όλα τα προϊόντα"], ["/brands", "Μάρκες"], ["/katastimata", "Καταστήματα"], ["/ypiresies", "Υπηρεσίες"], ["/odigoi", "Οδηγοί αγοράς & blog"], ["/odigos-agoras", "Έξυπνος οδηγός αγοράς"], ["/nea", "Νέα & ανακοινώσεις"], ["/kartes-dorou", "Κάρτες δώρου"], ["/newsletter", "Newsletter"], ["/syxnes-erotiseis", "Συχνές ερωτήσεις"], ["/epikoinonia", "Επικοινωνία"], ["/renew", "Renew · ανακατασκευασμένα"], ["/etaireia", "Η εταιρεία"], ["/tropoi-pliromis", "Τρόποι πληρωμής"], ["/tropoi-apostolis", "Τρόποι αποστολής"], ["/epistrofes", "Επιστροφές"], ["/oroi-chrisis", "Όροι χρήσης"], ["/aporrito", "Πολιτική απορρήτου"], ["/cookies", "Cookies"], ["/prosvasimotita", "Προσβασιμότητα"], ["/oikonomika-stoixeia", "Οικονομικά στοιχεία"]] as const).map(([href, label]) => ({ href, label, kind: "Σελίδα" }));
const bare = (t: string) => t.toLocaleLowerCase("el-GR").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Οι σελίδες που ταιριάζουν με ό,τι γράφει ο χρήστης (όνομα ή διεύθυνση, χωρίς τόνους)· κενό ή σκέτο «/» = όλες. */
export function matchPages(pages: LinkPage[], q: string): LinkPage[] {
  const s = bare(q.trim() === "/" ? "" : q.trim());
  // «/κλιμ» ψάχνει και στο όνομα (χωρίς την κάθετο), όχι μόνο στη διεύθυνση
  const name = s.replace(/^\//, "");
  return s ? pages.filter((p) => bare(p.label).includes(name) || p.href.toLowerCase().includes(s)) : pages;
}

export interface WizardSource { kind: WizardScope["kind"]; id: string; code: string; title: string; startsAt: string | null; endsAt: string | null; ads: { id: string; slot: string; title: string; /** χρώμα και εικόνα για τη μικρογραφία */ color: string | null; image: string | null; designed: boolean; sticker: boolean; products: number }[] }
export interface WizardData {
  target: WizardScope & { code: string; title: string; /** η χρονιά που τρέχει (για τον έλεγχο παλιών χρονιών στα κείμενα) */ year: number };
  banners: WizardBanner[];
  promos: { id: string; label: string }[];
  landings: { id: string; label: string }[];
  /** τα stickers που έχουν ήδη τα banners (κλειδί → στοιχεία), για την προεπισκόπηση */
  stickers: Record<string, StickerParams>;
}
