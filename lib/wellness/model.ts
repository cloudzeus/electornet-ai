/**
 * Euronics Wellness: η ενότητα /wellness. Ένα έγγραφο ρυθμίσεων (CmsDocument «wellness.config»)
 * με πρόχειρο/δημοσιευμένο, όπως οι Ψηφιακοί κατάλογοι. Οι μετρήσεις πελατών ΔΕΝ αποθηκεύονται
 * πουθενά στον server (GDPR αρ. 9) — το My Wellness δουλεύει μόνο με localStorage στη συσκευή.
 */

import { cleanRegions, fitBlocks, type Region } from "@/lib/cms/custom-pages-core";
import type { BrandBlock } from "@/lib/cms/brand-store";

export type WellnessTheme = { title: string; text: string; image: string; href: string };

/** Οι ενότητες της σελίδας /wellness, μαζί με το hero τα ΣΤΑΘΕΡΑ ΚΟΜΜΑΤΙΑ της: μπαίνουν όπου θέλεις ανάμεσα στις περιοχές, δεν σβήνονται. */
export const WL_SECTIONS = ["themes", "showcase", "calc"] as const;
export type WlSection = (typeof WL_SECTIONS)[number];
export const WL_SECTION_LABEL: Record<WlSection, string> = {
  themes: "Θεματικές — «Τέσσερις δρόμοι»",
  showcase: "Βιτρίνα — «Προϊόντα και ιδέες, μαζί»",
  calc: "Υπολογιστές & Περιοδικό",
};

/** Τα σταθερά κομμάτια ως περιοχές του κοινού editor (κλειδί → όνομα). */
export const WL_FIXED: Record<"hero" | WlSection, string> = { hero: "Hero", ...WL_SECTION_LABEL };

export type WellnessDoc = {
  /** Η ενότητα φαίνεται δημόσια (η σελίδα /wellness απαντά). */
  visible: boolean;
  hero: { image: string; title: string; sub: string };
  /** Οι «δρόμοι» της αρχικής — έως 4 κάρτες με φωτογραφία και σύνδεσμο. */
  themes: WellnessTheme[];
  /** Βιτρίνα «Προϊόντα και ιδέες, μαζί»: προϊόντα με τη σειρά τους. */
  showcaseIds: string[];
  /** Slugs κατηγοριών Blog — τα άρθρα τους γίνονται κάρτες περιεχομένου ανάμεσα στα προϊόντα. */
  blogCategories: string[];
  /** Χειροκίνητα επιλεγμένα άρθρα βιτρίνας (slugs, με τη σειρά τους)· κενό = αυτόματα τα νεότερα των κατηγοριών. */
  articles: string[];
  calc: { title: string; text: string; recos: { bmi: string[]; tdee: string[]; whtr: string[] } };
  /** Τεύχος των Ψηφιακών καταλόγων που προβάλλεται ως «Περιοδικό Wellness». */
  magazineKey: string | null;
  /** Η σελίδα από πάνω προς τα κάτω: τα σταθερά κομμάτια (hero, θεματικές, βιτρίνα, υπολογιστές) και οι δικές σου περιοχές με στήλες. */
  regions: Region[];
  /** Τα components των δικών σου περιοχών (κείμενα, εικόνες, βίντεο, banners, προϊόντα…), όπως σε κάθε άλλη σελίδα. */
  blocks: BrandBlock[];
  /** Τίτλος & περιγραφή για τη Google· κενά = ο τίτλος/υπότιτλος του hero. */
  seo: { title: string; description: string };
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const idList = (v: unknown, max = 24) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x).slice(0, max) : []);

/**
 * `zones`: τα components των παλιών «Ζωνών σελίδων» του Wellness (πάνω / μετά τη βιτρίνα / τέλος). Μετράνε μόνο για έγγραφο
 * που δεν έχει ακόμη περιοχές: γίνονται περιοχές εκεί ακριβώς που ήταν, ώστε να μη χαθεί τίποτα στο πρώτο άνοιγμα.
 */
export function normalizeWellness(raw: unknown, zones: BrandBlock[] = []): WellnessDoc {
  const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
  const hero = (r.hero ?? {}) as Record<string, unknown>;
  const calc = (r.calc ?? {}) as Record<string, unknown>;
  const recos = (calc.recos ?? {}) as Record<string, unknown>;
  const themes = (Array.isArray(r.themes) ? r.themes : []).slice(0, 4).map((t) => {
    const x = (t && typeof t === "object" ? t : {}) as Record<string, unknown>;
    return { title: str(x.title, 60), text: str(x.text, 160), image: str(x.image, 500), href: str(x.href, 300) };
  });
  const made = Array.isArray(r.regions)
    ? { regions: r.regions as unknown[], blocks: (Array.isArray(r.blocks) ? r.blocks : []).filter((b): b is BrandBlock => !!b && typeof b === "object" && typeof (b as BrandBlock).id === "string" && typeof (b as BrandBlock).type === "string").slice(0, 80) }
    : legacyRegions(normalizeSections(r.sections), zones);
  const regions = cleanRegions(made.regions, WL_FIXED);
  return {
    visible: r.visible !== false,
    hero: { image: str(hero.image, 500) || DEFAULT_WELLNESS.hero.image, title: str(hero.title, 80) || DEFAULT_WELLNESS.hero.title, sub: str(hero.sub, 240) || DEFAULT_WELLNESS.hero.sub },
    themes: themes.length ? themes : DEFAULT_WELLNESS.themes,
    showcaseIds: idList(r.showcaseIds),
    blogCategories: idList(r.blogCategories, 6),
    articles: idList(r.articles, 6),
    calc: {
      title: str(calc.title, 90) || DEFAULT_WELLNESS.calc.title,
      text: str(calc.text, 240) || DEFAULT_WELLNESS.calc.text,
      recos: { bmi: idList(recos.bmi, 4), tdee: idList(recos.tdee, 4), whtr: idList(recos.whtr, 4) },
    },
    magazineKey: typeof r.magazineKey === "string" && r.magazineKey ? r.magazineKey.slice(0, 80) : null,
    regions,
    blocks: fitBlocks(regions, made.blocks),
    seo: (() => { const s = (r.seo ?? {}) as Record<string, unknown>; return { title: str(s.title, 70), description: str(s.description, 170) }; })(),
  };
}

/** Έγγραφο πριν από τις περιοχές: hero, οι ενότητες με τη σειρά που είχαν, και κάθε παλιά ζώνη που έχει components ως περιοχή στη θέση της. */
function legacyRegions(sections: WlSection[], zones: BrandBlock[]): { regions: Region[]; blocks: BrandBlock[] } {
  const zoneOf = (b: BrandBlock) => (b.zone === "after" || b.zone === "bottom" ? b.zone : "top");
  const part = (k: keyof typeof WL_FIXED): Region => ({ id: k, name: WL_FIXED[k], layout: "1", fixed: k });
  const free = (id: string, name: string): Region[] => (zones.some((b) => zoneOf(b) === id) ? [{ id, name, layout: "1" }] : []);
  return {
    regions: [part("hero"), ...free("top", "Κάτω από το hero"), ...sections.flatMap((s) => [part(s), ...(s === "showcase" ? free("after", "Μετά τη βιτρίνα") : [])]), ...free("bottom", "Τέλος σελίδας")],
    blocks: zones.map((b) => ({ ...b, zone: `${zoneOf(b)}-0` })),
  };
}

/** Κρατά μόνο έγκυρες, μοναδικές ενότητες και συμπληρώνει στο τέλος όσες λείπουν (παλιά έγγραφα χωρίς πεδίο = σημερινή σειρά). */
function normalizeSections(v: unknown): WlSection[] {
  const seen = (Array.isArray(v) ? v : []).filter((x): x is WlSection => (WL_SECTIONS as readonly string[]).includes(x as string));
  return [...new Set([...seen, ...WL_SECTIONS])];
}

/** Αρχικό περιεχόμενο = το εγκεκριμένο mockup (κείμενα + φωτογραφίες σε /public/wellness). */
export const DEFAULT_WELLNESS: WellnessDoc = {
  visible: true,
  hero: {
    image: "/wellness/hero.jpg",
    title: "Ζήσε καλύτερα, κάθε μέρα.",
    sub: "Συσκευές, εργαλεία και ιδέες για πιο υγιεινή διατροφή, κίνηση και ξεκούραση — με μετρήσεις που βλέπεις μόνο εσύ.",
  },
  themes: [
    { title: "Υγιεινή διατροφή", text: "Air fryers, blenders, αποχυμωτές, ζυγαριές κουζίνας, ατμομάγειρες.", image: "/wellness/food.jpg", href: "" },
    { title: "Γυμναστική στο σπίτι", text: "Διάδρομοι, walking pads, ποδήλατα, όργανα και αξεσουάρ.", image: "/wellness/fitness.jpg", href: "" },
    { title: "Smart health", text: "Έξυπνες ζυγαριές, smartwatches, fitness trackers, πιεσόμετρα.", image: "/wellness/scale.jpg", href: "" },
    { title: "Χαλάρωση & φροντίδα", text: "Συσκευές μασάζ, καθαριστές αέρα, υγραντήρες, περιποίηση.", image: "/wellness/relax.jpg", href: "" },
  ],
  showcaseIds: [],
  blogCategories: [],
  articles: [],
  calc: {
    title: "Πόσες θερμίδες χρειάζεσαι στα αλήθεια;",
    text: "Εργαλεία για BMI, μεταβολισμό, ημερήσιες θερμίδες και αναλογία μέσης — χωρίς εγγραφή, χωρίς να αποθηκεύεται τίποτα.",
    recos: { bmi: [], tdee: [], whtr: [] },
  },
  magazineKey: null,
  regions: (["hero", ...WL_SECTIONS] as const).map((k) => ({ id: k, name: WL_FIXED[k], layout: "1", fixed: k })),
  blocks: [],
  seo: { title: "", description: "" },
};
