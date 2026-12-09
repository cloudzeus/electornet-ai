import "server-only";
import { swr } from "@/lib/cache/swr";
import type { Store as StoreRow } from "@prisma/client";
import { db } from "@/lib/db";
import type { Store } from "@/lib/data/types";
import { stores as fixtureStores } from "@/lib/data/fixtures/stores";
import { distanceKm } from "./geocode";
import { partnerLiveStockOn } from "@/lib/delivery/server";

/**
 * @dynamic Stores for the storefront, from the Store table (imported from
 * euronics.gr, edited in /admin/stores). Falls back to the fixtures while the
 * table is empty. `distanceKm` is measured from `origin` (visitor geo-IP or
 * Syntagma), `openUntil` from today's hours.
 */
export const SYNTAGMA = { lat: 37.9755, lng: 23.7348 };
const DAYS = ["Κυρ", "Δευ", "Τρί", "Τετ", "Πέμ", "Παρ", "Σάβ"];
type Hour = { day: number; open: string; close: string };

export function openUntilToday(hours: unknown, now = new Date()): string {
  const list = Array.isArray(hours) ? (hours as Hour[]) : [];
  const h = list.find((x) => x.day === now.getDay());
  return h?.close && h.close !== "—" ? h.close : "κλειστά";
}

export function toStoreView(r: StoreRow, origin = SYNTAGMA): Store {
  const list = Array.isArray(r.hours) ? (r.hours as Hour[]) : [];
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    member: r.member ?? undefined,
    address: r.address,
    zip: r.zip,
    city: r.city,
    region: r.region,
    phone: r.phone ?? undefined,
    email: r.email ?? undefined,
    distanceKm: Math.round(distanceKm(origin, { lat: r.lat, lng: r.lng }) * 10) / 10,
    openUntil: openUntilToday(r.hours),
    hours: [1, 2, 3, 4, 5, 6, 0].map((d) => { const h = list.find((x) => x.day === d); return { day: DAYS[d], open: h?.open ?? "—", close: h?.close ?? "—" }; }),
    services: Array.isArray(r.services) ? (r.services as string[]) : [],
    lat: r.lat,
    lng: r.lng,
  };
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Τα ενεργά καταστήματα — σε κάθε σελίδα προϊόντος και 2× στην αρχική· μνήμη 1′ (έως 10′), μηδενίζεται από τη διαχείριση. */
const storeRows = swr(() => db.store.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { name: "asc" }] }), 60_000, { maxStaleMs: 10 * 60_000 });
export const resetStoresCache = () => storeRows.reset();
export async function dbStores(origin = SYNTAGMA): Promise<Store[] | null> {
  const rows = await storeRows().catch(() => []);
  return rows.length ? rows.map((r) => toStoreView(r, origin)) : null;
}

export async function findStores(q?: { q?: string; region?: string; service?: string }, origin = SYNTAGMA): Promise<Store[]> {
  let list = (await dbStores(origin)) ?? fixtureStores.slice();
  if (q?.region) list = list.filter((s) => s.region === q.region);
  if (q?.service) list = list.filter((s) => s.services.includes(q.service!));
  if (q?.q) { const n = norm(q.q); list = list.filter((s) => norm(`${s.name} ${s.city} ${s.zip} ${s.region} ${s.address}`).includes(n)); }
  return list.sort((a, b) => a.distanceKm - b.distanceKm);
}

/** Σημεία Click & Collect: μόνο ενεργά καταστήματα συνεργάτη «συνεργαζόμενου με το eshop». Το δίκτυο καταστημάτων δείχνει όλα. */
export async function pickupStoreIds(): Promise<Set<string>> {
  const rows = await db.store.findMany({ where: { active: true, partner: { active: true, cooperating: true } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}

export async function findStoreBySlug(slug: string, origin = SYNTAGMA): Promise<Store | null> {
  const row = await db.store.findUnique({ where: { slug } }).catch(() => null);
  if (row) return toStoreView(row, origin);
  return fixtureStores.find((s) => s.slug === slug) ?? null;
}

export async function storeRegions(): Promise<string[]> {
  const rows = await db.store.groupBy({ by: ["region"], where: { active: true }, _count: { _all: true }, orderBy: { region: "asc" } }).catch(() => []);
  return rows.length ? rows.map((r) => r.region) : [...new Set(fixtureStores.map((s) => s.region))].sort();
}

export async function nearestStores(p: { lat: number; lng: number }, limit = 5): Promise<Store[]> {
  const list = (await dbStores(p)) ?? fixtureStores.map((s) => ({ ...s, distanceKm: Math.round(distanceKm(p, s) * 10) / 10 }));
  return list.sort((a, b) => a.distanceKm - b.distanceKm).slice(0, limit);
}

/** Όριο φρεσκάδας για να φανεί απόθεμα συνεργάτη στον πελάτη. shortcut: ένα όριο (όχι ανά τύπο σύνδεσης, που δεν το ξέρει το StoreAvailability)· αν χρειαστεί αυστηρότερο ανά τύπο, κράτα τον τύπο στη γραμμή. */
const PARTNER_FRESH_H = 48;

/**
 * Πραγματικό απόθεμα του προϊόντος ανά κατάστημα → { storeId: τεμάχια }· κενό όταν δεν υπάρχουν στοιχεία ή ο διακόπτης
 * «Ζωντανό απόθεμα» (Ρυθμίσεις → Αποστολές) είναι κλειστός. Δικά μας καταστήματα (StoreStock) + συνεργάτες σε διάθεση
 * (StoreAvailability με shadow=false και φρέσκα δεδομένα).
 */
export async function storeStockFor(productId: string, fromDb: boolean): Promise<Record<string, number>> {
  if (!fromDb || !(await partnerLiveStockOn())) return {};
  const fresh = new Date(Date.now() - PARTNER_FRESH_H * 3600_000);
  const [own, partner] = await Promise.all([
    db.storeStock.groupBy({ by: ["storeId"], where: { variant: { productId }, qty: { gt: 0 }, store: { active: true } }, _sum: { qty: true } }),
    db.storeAvailability.findMany({ where: { variant: { productId }, shadow: false, state: { not: "out" }, seenAt: { gte: fresh }, store: { active: true } }, select: { storeId: true, qty: true } }),
  ]);
  const map: Record<string, number> = Object.fromEntries(own.map((r) => [r.storeId, r._sum.qty ?? 0]));
  for (const r of partner) map[r.storeId] = (map[r.storeId] ?? 0) + (r.qty ?? 0);
  return map;
}
