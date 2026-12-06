import { db } from "../lib/db";
import { writeFileSync } from "fs";
(async () => {
  const stores = await db.store.findMany({ select: { id: true, slug: true, name: true, member: true, address: true, city: true, zip: true, phone: true, email: true, active: true, lat: true, lng: true, services: true, siteId: true, erpBranch: true, partner: { select: { id: true, name: true, afm: true, active: true, cooperating: true, s1Group: true } } } });
  const partners = await db.partner.findMany({ select: { id: true, name: true, afm: true, active: true, cooperating: true, s1Business: true, s1Group: true, email: true, city: true, _count: { select: { stores: true, branches: true } } } });
  const branches = await db.partnerBranch.findMany({ select: { id: true, name: true, address: true, city: true, zip: true, partnerId: true, storeId: true, s1Missing: true } });
  writeFileSync(process.argv[2], JSON.stringify({ stores, partners, branches }));
  console.log({ stores: stores.length, active: stores.filter(s => s.active).length, pickup: stores.filter(s => s.active && s.partner?.active && s.partner?.cooperating).length, noPartner: stores.filter(s => !s.partner).length, partners: partners.length, coop: partners.filter(p => p.cooperating && p.active).length, branches: branches.length });
  await db.$disconnect(); process.exit(0);
})();
