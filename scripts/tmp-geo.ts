import { db } from "../lib/db";
import { geocodePending } from "../lib/softone/purchases";
(async () => {
  const t0 = Date.now();
  for (let round = 1; ; round++) {
    const left = await db.address.count({ where: { lat: null, geocodedAt: null } });
    if (!left) break;
    const r = await geocodePending(undefined, 200);
    console.log(`γύρος ${round}: βρέθηκαν ${r.ok} · δεν βρέθηκαν ${r.missed} · απομένουν ${left - r.ok - r.missed} · ${Math.round((Date.now() - t0) / 60000)}′`);
    if (!r.ok && !r.missed) break;
  }
  console.log("ΤΕΛΟΣ geocode", JSON.stringify({ geocoded: await db.address.count({ where: { lat: { not: null } } }), missed: await db.address.count({ where: { lat: null, geocodedAt: { not: null } } }) }));
  await db.$disconnect(); process.exit(0);
})();
