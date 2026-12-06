import "dotenv/config";
import { writeFileSync } from "node:fs";
import { db } from "../../../lib/db";
// Στιγμιότυπο καταλόγου για την αντιπαραβολή SoftOne ↔ νέο eshop (αρχείο JSON στο argv[2]).
(async () => {
  const [items, prods, sets, brands, cats, wcats, groups] = await Promise.all([
    db.s1Item.findMany({ select: { mtrl: true, code: true, name: true, barcode: true, active: true, missing: true, webExcluded: true, webCat1: true, webCat2: true, specGroupS1Id: true, eshopPrice: true, stockCentral: true, stockByWh: true, availText: true, manufacturerS1Id: true } }),
    db.product.findMany({ select: { id: true, erpCode: true, slug: true, kind: true, source: true, active: true, publishReady: true, publishMissing: true, soldAlone: true, soldAloneMode: true, price: true, stock: true, availLabel: true, availState: true, setSpcs: true, title: true, categoryId: true, brand: { select: { name: true, s1Id: true } as any }, _count: { select: { media: { where: { kind: "image", hidden: false } } } } } as any }),
    db.s1Set.findMany({ include: { lines: { orderBy: { lineNum: "asc" } } } }),
    db.brand.findMany({ select: { name: true, s1Id: true } as any }).catch(() => []),
    db.category.findMany({ select: { id: true, name: true, parentId: true, active: true } as any }),
    db.s1WebCategory.findMany(),
    db.s1SpecGroup.findMany({ select: { s1Id: true, name: true, active: true } }),
  ]);
  writeFileSync(process.argv[2], JSON.stringify({ items, prods, sets, brands, cats, wcats, groups }));
  console.log(items.length, prods.length, sets.length);
  await db.$disconnect(); process.exit(0);
})();
