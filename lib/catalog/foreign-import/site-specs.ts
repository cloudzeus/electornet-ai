import "server-only";
import { db } from "@/lib/db";
import { siteSpecWrites, type SiteSpecWrites } from "@/lib/catalog/foreign-import/plan-core";

/** «Μόνο στο site» → Spec του προϊόντος στη βάση μας (source "import"), σε ένα transaction. Ποτέ SoftOne. */
export async function applySiteSpecWrites(productId: string, w: Pick<SiteSpecWrites, "create" | "update">) {
  if (!w.create.length && !w.update.length) return;
  await db.$transaction([
    ...w.update.map((u) => db.spec.update({ where: { id: u.id }, data: { value: u.value } })),
    ...(w.create.length ? [db.spec.createMany({ data: w.create.map((x) => ({ ...x, productId })) })] : []),
  ]);
}

/** Διαβάζει τα τωρινά Spec του προϊόντος, σχεδιάζει (χωρίς διπλά) και γράφει. */
export async function writeSiteSpecs(productId: string, incoming: Record<string, string>): Promise<SiteSpecWrites> {
  const have = await db.spec.findMany({ where: { productId }, select: { id: true, key: true, value: true, source: true } });
  const w = siteSpecWrites(have.map((s) => ({ ...s, source: s.source ?? "" })), incoming);
  await applySiteSpecWrites(productId, w);
  return w;
}
