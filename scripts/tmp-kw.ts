import { db } from "@/lib/db";
async function main() {
  for (const kw of ["tablet", "iPad", "MacBook", "laptop", "Chromebook", "iPhone", "κινητό", "ηχείο", "soundbar"]) {
    const n = await db.product.count({ where: { active: true, stock: { gt: 0 }, title: { contains: kw, mode: "insensitive" }, media: { some: { kind: "image", hidden: false } } } });
    console.log(kw, "→", n);
  }
}
main().finally(() => db.$disconnect());
