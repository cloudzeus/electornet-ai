/**
 * Οθόνη κατάστασης καμπάνιας — καθαρή λογική (χωρίς βάση): αν ένα banner φαίνεται στο site, αν τα κείμενά του συμφωνούν
 * με την καμπάνια, και πόσα κλικ φέρνει στις 100 προβολές.
 */

export type BannerState = "live" | "scheduled" | "expired" | "blocked" | "paused" | "draft";
/** `on` = ο πελάτης το βλέπει τώρα. */
export const BANNER_STATE: Record<BannerState, { label: string; on: boolean; help: string }> = {
  live: { label: "Στο site", on: true, help: "Ο πελάτης το βλέπει τώρα." },
  scheduled: { label: "Προγραμματισμένο", on: false, help: "Δημοσιευμένο, θα φανεί μόλις έρθει η ημερομηνία έναρξής του." },
  expired: { label: "Έληξε", on: false, help: "Πέρασε η ημερομηνία λήξης του, δεν φαίνεται πια." },
  blocked: { label: "Η προσφορά του δεν τρέχει", on: false, help: "Δημοσιευμένο, αλλά η προσφορά που δείχνει δεν είναι ενεργή — γι' αυτό το site το κρύβει." },
  paused: { label: "Σε παύση", on: false, help: "Κάποιος το σταμάτησε. Δεν φαίνεται μέχρι να ξαναδημοσιευτεί." },
  draft: { label: "Πρόχειρο", on: false, help: "Δεν έχει δημοσιευτεί ποτέ, ο πελάτης δεν το βλέπει." },
};

/** Το ίδιο φίλτρο με το site (lib/promo/landing.ts → loadAds). `promoLive`: null = το banner δεν δείχνει προσφορά. */
export function bannerState(a: { status: string; startsAt: Date | null; endsAt: Date | null; promoLive: boolean | null }, now: Date): BannerState {
  if (a.status !== "active") return a.status === "paused" ? "paused" : "draft";
  if (a.endsAt && a.endsAt <= now) return "expired";
  if (a.startsAt && a.startsAt > now) return "scheduled";
  return a.promoLive === false ? "blocked" : "live";
}

// αρχή του ονόματος κάθε μήνα, χωρίς τόνους (πιάνει «Δεκ», «Δεκεμβρίου», «Δεκέμβρη»)
const MONTHS = ["ιαν", "φεβ", "μαρ", "απρ", "μαι", "ιουν", "ιουλ", "αυγ", "σεπ", "οκτ", "νοε", "δεκ"];
const MONTH_SHORT = ["Ιαν", "Φεβ", "Μαρ", "Απρ", "Μαΐ", "Ιουν", "Ιουλ", "Αυγ", "Σεπ", "Οκτ", "Νοε", "Δεκ"];
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export interface TextCheck { /** λήξη της καμπάνιας */ endsAt: Date; /** κωδικοί κουπονιών της καμπάνιας */ coupons: string[]; /** προϊόντα της προσφοράς· null = δεν μετριούνται (ολόκληρες κατηγορίες / μάρκες) */ products: number | null }

/**
 * Τι γράφει το banner που δεν συμφωνεί με την καμπάνια — τα λάθη που μένουν όταν ένα banner αντιγράφεται από παλιά καμπάνια:
 * άλλη ημερομηνία λήξης, κουπόνι που δεν υπάρχει, άλλος αριθμός προϊόντων. Κενή λίστα = συμφωνεί.
 */
export function textIssues(text: string, c: TextCheck): string[] {
  const out: string[] = [];
  const [, m, d] = c.endsAt.toLocaleDateString("sv-SE", { timeZone: "Europe/Athens" }).split("-").map(Number);
  const ends = `${d} ${MONTH_SHORT[m - 1]}`;
  for (const x of text.matchAll(/(?:έως|εως|μέχρι|μεχρι)\s+(?:τις\s+|την\s+|και\s+)*(\d{1,2})(?:\/(\d{1,2})|(?:η|ης)?\s+(\p{L}{3,}))/giu)) {
    const month = x[2] ? Number(x[2]) : MONTHS.findIndex((p) => plain(x[3]).startsWith(p)) + 1;
    if (!month) continue; // «έως 20 τεμάχια»: δεν είναι ημερομηνία
    if (Number(x[1]) !== d || month !== m) out.push(`Γράφει «${x[0].replace(/\s+/g, " ")}»· η καμπάνια λήγει ${ends}`);
  }
  if (!c.coupons.length && /κουπον/.test(plain(text))) out.push("Μιλά για κουπόνι· η καμπάνια δεν έχει κουπόνι");
  const n = text.match(/(\d+)\s+(?:συσκευ[έε]ς|προ[ϊι]όντα)/iu);
  if (n && c.products != null && Number(n[1]) !== c.products) out.push(`Γράφει «${n[0]}»· η προσφορά έχει ${c.products} προϊόντα`);
  return out;
}

/** Κλικ στις 100 προβολές· null όταν δεν έχει προβολές. `thin` = λίγες προβολές, ο αριθμός δεν λέει πολλά ακόμη. */
export function clickRate(clicks: number, impressions: number): { rate: number; thin: boolean } | null {
  return impressions > 0 ? { rate: (clicks / impressions) * 100, thin: impressions < 2000 } : null;
}
