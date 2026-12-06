import { db } from "../lib/db";
import { readFileSync } from "fs";
import { geocodeAddress, distanceKm } from "../lib/stores/geocode";
// Διευθύνσεις καταστημάτων όπως τις γράφει το Excel συμβάσεων eshop· σημείο χάρτη μόνο αν βρεθεί η οδός.
(async () => {
  const list = JSON.parse(readFileSync(process.argv[2], "utf8")) as { id: string; n: string; address: string; city: string; zip: string }[];
  for (const f of list) {
    const s = await db.store.findUniqueOrThrow({ where: { id: f.id }, select: { address: true, city: true, zip: true, lat: true, lng: true, geocoded: true } });
    const r = await geocodeAddress(`${f.address}, ${f.zip} ${f.city}, Ελλάδα`);
    const d = r ? distanceKm(s, r) : null;
    const point = r && d! < 15 ? { lat: r.lat, lng: r.lng, geocoded: "nominatim", geoLat: r.lat, geoLng: r.lng, geoLabel: r.label, geoDeltaKm: d } : {};
    await db.store.update({ where: { id: f.id }, data: { address: f.address, city: f.city, zip: f.zip, ...point } });
    await db.auditLog.create({ data: { staffId: null, action: "stores.eshop-list.address", entity: "Store", entityId: f.id, before: s, after: { address: f.address, city: f.city, zip: f.zip, ...point } } });
    console.log(`#${f.n} ${s.address}, ${s.city} → ${f.address}, ${f.city} | χάρτης: ${r ? `${r.label.slice(0, 70)} (${d!.toFixed(2)} km)${"lat" in point ? "" : " — ΔΕΝ εφαρμόστηκε"}` : "δεν βρέθηκε, μένει το παλιό σημείο"}`);
    await new Promise((res) => setTimeout(res, 1100));
  }
  await db.$disconnect(); process.exit(0);
})();
