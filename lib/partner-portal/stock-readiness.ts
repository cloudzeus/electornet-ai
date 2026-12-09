import "server-only";
import { db } from "@/lib/db";
import { engine } from "@/lib/b2b-engine/client";

/**
 * Κριτήρια πριν την «Έναρξη διάθεσης» ενός συνεργάτη (Φάση 2 §3.Α.3), κοινά για την οθόνη admin και την εργασία
 * ειδοποιήσεων. Αντιστοίχιση ≥ 80%, 3 συνεχόμενα καθαρά runs, 0 ανοιχτές καραντίνες, φρέσκα δεδομένα.
 */
export const MATCH_MIN = 0.8;
export const STREAK_MIN = 3;
/** Όριο φρεσκάδας ανά τύπο σύνδεσης (ώρες). manual ανεβάζει ο άνθρωπος, γι' αυτό πιο χαλαρό. */
const staleHoursFor = (type: string) => (type === "manual" || type === "push" ? 48 : 6);

export type Readiness = {
  matchPct: number; matched: number; resolvable: number;
  lastSeen: Date | null; stale: boolean;
  openQuarantine: boolean; cleanStreak: number; fails7d: number;
  criteria: { match: boolean; runs: boolean; quarantine: boolean; fresh: boolean };
  ready: boolean;
};

const CLEAN = new Set(["ok", "unchanged"]);

export async function partnerReadiness(partnerId: string): Promise<Readiness> {
  const [links, conns] = await Promise.all([
    db.partnerProductLink.groupBy({ by: ["status"], where: { partnerId }, _count: { _all: true } }),
    db.partnerConnection.findMany({ where: { partnerId, active: true }, select: { id: true, type: true } }),
  ]);
  const n = (s: string) => links.find((l) => l.status === s)?._count._all ?? 0;
  const matched = n("auto") + n("approved");
  const resolvable = matched + n("pending"); // rejected = γνωστά εκτός καταλόγου, δεν μετρούν
  const matchPct = resolvable ? matched / resolvable : 0;

  let lastSeen: Date | null = null, openQuarantine = false, fails7d = 0, stale = conns.length === 0;
  let cleanStreak = conns.length ? Infinity : 0;
  const weekAgo = Date.now() - 7 * 864e5;
  for (const c of conns) {
    const [runsR, stockR] = await Promise.all([engine.runs(c.id, 10), engine.stock(c.id, { limit: 1 })]);
    const runs = runsR.ok ? runsR.data.runs : [];
    if (runs[0]?.outcome === "quarantined") openQuarantine = true;
    let streak = 0;
    for (const r of runs) { if (CLEAN.has(r.outcome)) streak++; else break; }
    cleanStreak = Math.min(cleanStreak, streak);
    fails7d += runs.filter((r) => (r.outcome === "failed" || r.outcome === "quarantined") && Date.parse(r.startedAt) >= weekAgo).length;
    const seen = stockR.ok && stockR.data.totals.lastSeen ? new Date(stockR.data.totals.lastSeen) : null;
    if (seen && (!lastSeen || seen > lastSeen)) lastSeen = seen;
    if (!seen || Date.now() - seen.getTime() > staleHoursFor(c.type) * 3600_000) stale = true;
  }
  if (!Number.isFinite(cleanStreak)) cleanStreak = 0;

  const criteria = { match: matchPct >= MATCH_MIN, runs: cleanStreak >= STREAK_MIN, quarantine: !openQuarantine, fresh: !stale };
  return { matchPct, matched, resolvable, lastSeen, stale, openQuarantine, cleanStreak, fails7d, criteria, ready: Object.values(criteria).every(Boolean) };
}
