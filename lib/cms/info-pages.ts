import type { BrandTheme } from "./brand-store";

/**
 * Πληροφοριακές σελίδες με ζώνες (Περιεχόμενο → Ζώνες σελίδων). Κάθε σελίδα ορίζει ποιες ζώνες έχει.
 * Η αρχική, οι λίστες, η σελίδα προϊόντος και το καλάθι ΔΕΝ είναι εδώ (ακόμη).
 */
export type InfoZone = "top" | "after" | "aside" | "bottom";
export const INFO_ZONES: Record<InfoZone, { label: string; help: string }> = {
  top: { label: "Κάτω από την εισαγωγή", help: "Σε όλο το πλάτος, ακριβώς κάτω από τον τίτλο της σελίδας — για banner, ανακοίνωση, προσφορά." },
  after: { label: "Μετά το κείμενο", help: "Στη στήλη του κειμένου, μετά το περιεχόμενο της σελίδας." },
  aside: { label: "Πλευρική στήλη", help: "Στενή στήλη δίπλα στο κείμενο (σε κινητό μετά το κείμενο). Ταιριάζει σε κουπόνι, διαφήμιση στήλης, ένα κατάστημα." },
  bottom: { label: "Τέλος σελίδας", help: "Σε όλο το πλάτος, στο τέλος — για προϊόντα, προσφορές, καταστήματα." },
};

export type InfoPage = { key: string; path: string; title: string; zones: InfoZone[]; asideSide?: "left" | "right"; main?: string; /** δικά της ονόματα ζωνών, όταν τα γενικά δεν περιγράφουν τη θέση */ labels?: Partial<Record<InfoZone, { label: string; help: string }>> };
/** Όνομα και εξήγηση μιας ζώνης όπως λέγεται στη συγκεκριμένη σελίδα. */
export const zoneInfo = (page: InfoPage | undefined, z: InfoZone) => page?.labels?.[z] ?? INFO_ZONES[z];
const POLICY = (key: string, title: string): InfoPage => ({ key, path: `/${key}`, title, zones: ["top", "after", "aside", "bottom"] });
export const INFO_PAGES: InfoPage[] = [
  { key: "epikoinonia", path: "/epikoinonia", title: "Επικοινωνία", zones: ["top", "aside", "bottom"], asideSide: "right", main: "Φόρμα επικοινωνίας" },
  { key: "syxnes-erotiseis", path: "/syxnes-erotiseis", title: "Συχνές ερωτήσεις", zones: ["top", "after", "aside", "bottom"] },
  POLICY("tropoi-apostolis", "Τρόποι αποστολής"),
  POLICY("tropoi-pliromis", "Τρόποι πληρωμής"),
  POLICY("epistrofes", "Επιστροφές"),
  POLICY("etaireia", "Η εταιρεία"),
  POLICY("oroi-chrisis", "Όροι χρήσης"),
  POLICY("aporrito", "Απόρρητο"),
  POLICY("cookies", "Cookies"),
  POLICY("oikonomika-stoixeia", "Οικονομικά στοιχεία"),
  {
    key: "blog", path: "/blog", title: "Blog · λίστα άρθρων", zones: ["top", "after", "bottom"], main: "Κάρτες άρθρων",
    labels: {
      top: { label: "Πάνω από τα άρθρα", help: "Σε όλο το πλάτος, κάτω από τον τίτλο και τα φίλτρα κατηγοριών. Για banner, ανακοίνωση, προσφορά." },
      after: { label: "Ανάμεσα στα άρθρα", help: "Μετά το πρώτο, μεγάλο άρθρο και πριν από τα υπόλοιπα. Φαίνεται και στις σελίδες κατηγοριών και συγγραφέων." },
      bottom: { label: "Τέλος σελίδας", help: "Σε όλο το πλάτος, κάτω από τα άρθρα. Για προϊόντα, προσφορές, καταστήματα." },
    },
  },
  {
    key: "wellness", path: "/wellness", title: "Euronics Wellness", zones: ["top", "after", "bottom"], main: "Βιτρίνα Wellness",
    labels: {
      top: { label: "Κάτω από το hero", help: "Σε όλο το πλάτος, ανάμεσα στο hero και τις τέσσερις θεματικές. Για διαφημιστικό banner ή προσφορά." },
      after: { label: "Μετά τη βιτρίνα", help: "Κάτω από τα προϊόντα και τα άρθρα, πριν από τους υπολογιστές και το περιοδικό." },
      bottom: { label: "Τέλος σελίδας", help: "Σε όλο το πλάτος, κάτω από όλα. Για προϊόντα, προσφορές, καταστήματα." },
    },
  },
  {
    // μία ρύθμιση για ΟΛΑ τα άρθρα· η προεπισκόπηση ανοίγει το πιο πρόσφατο (app/admin/(shell)/cms/pages/[key])
    key: "blog-arthro", path: "/blog", title: "Blog · σελίδα άρθρου (όλα τα άρθρα)", zones: ["top", "after", "aside", "bottom"], asideSide: "right", main: "Κείμενο άρθρου",
    labels: {
      top: { label: "Κάτω από την εικόνα", help: "Σε όλο το πλάτος, ανάμεσα στην κεφαλίδα του άρθρου και το κείμενο. Και στα δύο πρότυπα." },
      after: { label: "Μετά το κείμενο", help: "Στη στήλη του κειμένου, μόλις τελειώσει το άρθρο και πριν από τον συγγραφέα." },
      aside: { label: "Πλευρική στήλη", help: "Μόνο στα άρθρα με πρότυπο «Με στήλη»: κάτω από τα περιεχόμενα, μένει στην οθόνη όσο κυλά το κείμενο. Σε κινητό πέφτει μετά το κείμενο." },
      bottom: { label: "Τέλος σελίδας", help: "Σε όλο το πλάτος, κάτω από το «Διάβασε ακόμη». Για προϊόντα και προσφορές." },
    },
  },
];
export const infoPage = (key: string) => INFO_PAGES.find((p) => p.key === key);

/** Χρώματα Euronics για τα components στις πληροφοριακές σελίδες (τα ίδια components με τις σελίδες μαρκών). */
export const EURONICS_THEME: BrandTheme = { mode: "light", bg: "#ffffff", bg2: "#f3f5f9", ink: "#1a1a1a", muted: "#595959", accent: "#1d428a", accentInk: "#ffffff" };
