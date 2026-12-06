import { db } from "../lib/db";
import fs from "node:fs";
const [oldPath, out] = process.argv.slice(2);
const old: { url: string; mtrl: string; barcode: string; name: string }[] = JSON.parse(fs.readFileSync(oldPath, "utf8"));
const byMtrl = new Map(old.filter((o) => o.mtrl).map((o) => [o.mtrl, o]));
async function main() {
const IMG = { kind: "image", hidden: false } as const;
const rows = await db.product.findMany({ where: { source: "softone", active: true, kind: "item", media: { none: IMG } }, select: { id: true, sku: true, erpCode: true, title: true, brand: { select: { name: true } } }, orderBy: { sku: "asc" } });
const res = rows.map((p) => ({ ...p, old: byMtrl.get(String(p.erpCode)) ?? null }));
fs.writeFileSync(out, JSON.stringify(res, null, 1));
console.log(rows.length, "χωρίς φωτογραφία ·", res.filter((r) => r.old).length, "στο παλιό site");
for (const r of res) console.log(r.erpCode, r.sku, "|", r.title.slice(0, 60), "|", r.old ? r.old.url.slice(24, 90) : "—");
await db.$disconnect();
}
main();
