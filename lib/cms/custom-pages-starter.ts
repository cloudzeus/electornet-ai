import type { BrandBlock } from "./brand-store";
import { newBlock } from "./blocks-catalog";
import { newRegion, zoneKey, type CustomPage } from "./custom-pages-core";

export type Starter = "landing" | "empty";
export const STARTERS: { key: Starter; label: string; help: string }[] = [
  { key: "landing", label: "Έτοιμη δομή", help: "Μεγάλη εικόνα με τίτλο, κείμενο δίπλα σε εικόνα, προϊόντα που διαλέγεις εσύ, συχνές ερωτήσεις και στοιχεία επικοινωνίας. Αλλάζεις ή σβήνεις ό,τι θέλεις." },
  { key: "empty", label: "Κενή σελίδα", help: "Μία άδεια περιοχή. Προσθέτεις εσύ περιοχές και components." },
];

/** Η αρχική μορφή μιας νέας σελίδας. Τα components μπαίνουν με τις προεπιλογές τους· ό,τι λείπει το δείχνει ο έλεγχος πριν τη δημοσίευση. */
export function starterPage(kind: Starter, title: string): CustomPage {
  if (kind === "empty") return { title, regions: [newRegion("Περιοχή 1")], blocks: [] };
  const top = newRegion("Κορυφή"), what = newRegion("Τι είναι", "2-1"), products = newRegion("Προϊόντα"), end = newRegion("Ερωτήσεις και επικοινωνία", "1-1");
  const at = (zone: string, b: BrandBlock, extra: Partial<BrandBlock> = {}) => ({ ...b, ...extra, zone }) as BrandBlock;
  return {
    title,
    regions: [top, what, products, end],
    blocks: [
      at(zoneKey(top.id, 0), newBlock("banner", "Euronics"), { title, height: "l" } as Partial<BrandBlock>),
      at(zoneKey(what.id, 0), newBlock("text", "Euronics")),
      at(zoneKey(what.id, 1), newBlock("banner", "Euronics"), { height: "s", overlay: "none" } as Partial<BrandBlock>),
      at(zoneKey(products.id, 0), newBlock("products-auto", "Euronics"), { kicker: "", title: "Τα προϊόντα της ενέργειας", source: "manual", productIds: [] } as Partial<BrandBlock>),
      at(zoneKey(end.id, 0), newBlock("faq", "Euronics")),
      at(zoneKey(end.id, 1), newBlock("contact", "Euronics")),
    ],
  };
}
