import { db } from "../lib/db";
import { readFileSync, writeFileSync } from "fs";
// Εφαρμόζει τη λίστα καταστημάτων eshop (Excel ΣΥΜΒΑΣΕΙΣ Νοε 2026): εμφάνιση + παραλαβή μόνο σε αυτά.
(async () => {
  const [planPath, backupPath] = process.argv.slice(2);
  const p = JSON.parse(readFileSync(planPath, "utf8")) as { activate: string[]; hide: string[]; link: { storeId: string; partnerId: string }[]; coopOn: string[]; coopOff: string[] };
  const ids = [...p.activate, ...p.hide, ...p.link.map((l) => l.storeId)];
  const before = {
    stores: await db.store.findMany({ where: { id: { in: ids } }, select: { id: true, active: true, partnerId: true } }),
    partners: await db.partner.findMany({ where: { id: { in: [...p.coopOn, ...p.coopOff] } }, select: { id: true, cooperating: true } }),
  };
  writeFileSync(backupPath, JSON.stringify(before));
  await db.$transaction([
    db.store.updateMany({ where: { id: { in: p.activate } }, data: { active: true } }),
    db.store.updateMany({ where: { id: { in: p.hide } }, data: { active: false } }),
    ...p.link.map((l) => db.store.update({ where: { id: l.storeId }, data: { partnerId: l.partnerId } })),
    db.partner.updateMany({ where: { id: { in: p.coopOn } }, data: { cooperating: true } }),
    db.partner.updateMany({ where: { id: { in: p.coopOff } }, data: { cooperating: false } }),
    db.auditLog.create({ data: { staffId: null, action: "stores.eshop-list.apply", entity: "Store", entityId: null, before: before as object, after: { source: "ΛΙΣΤΑ ΚΑΤΑΣΤΗΜΑΤΩΝ_ΣΥΜΒΑΣΕΙΣ MEGA ELECTRICS ΝΟΕΜΒΡΙΟΣ 2026 ESHOP", ...p } } }),
  ]);
  const visible = await db.store.count({ where: { active: true } });
  const pickup = await db.store.count({ where: { active: true, partner: { active: true, cooperating: true } } });
  const noCoords = await db.store.count({ where: { active: true, lat: 0, lng: 0 } });
  console.log({ visible, pickup, noCoords });
  await db.$disconnect(); process.exit(0);
})();
