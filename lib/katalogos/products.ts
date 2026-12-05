import "server-only";
import { getProductsByIds } from "@/lib/data/repo";
import type { Availability } from "@/lib/data/types";
import type { CatProduct } from "./render";

const availText = (a: Availability | undefined): string | null => {
  if (!a) return null;
  if (a.kind === "in-stock") return a.label ?? "Διαθέσιμο";
  if (a.kind === "days") return `Παράδοση ${a.min}–${a.max} ημέρες`;
  return a.label ?? "Κατόπιν παραγγελίας";
};

/** Τα στοιχεία των προϊόντων ενός καταλόγου ΟΠΩΣ ΙΣΧΥΟΥΝ ΤΩΡΑ — ο renderer δεν ξέρει από βάση. */
export async function catProducts(ids: string[]): Promise<Record<string, CatProduct>> {
  if (!ids.length) return {};
  const list = await getProductsByIds([...new Set(ids)].slice(0, 400));
  return Object.fromEntries(list.filter((p) => p.price > 0 || p.noPrice).map((p) => [p.id, {
    id: p.id, brand: p.brand, title: p.title, sku: p.sku, href: `/proion/${p.slug}`,
    image: p.image, price: p.price, wasPrice: p.wasPrice ?? null,
    energy: p.energy ? { cls: p.energy.cls, fiche: p.energy.fiche } : null,
    avail: availText(p.availability), ...(p.description ? { desc: p.description.slice(0, 220) } : {}),
  } satisfies CatProduct]));
}
