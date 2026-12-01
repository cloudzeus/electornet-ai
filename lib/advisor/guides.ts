/**
 * Μόνιμη γνώση ανά κατηγορία («οδηγός αγοράς»): τι μετράει, ποια νούμερα είναι καλά, και ποια κατάσταση του πελάτη
 * γίνεται ποιο κριτήριο πάνω στα ΠΡΑΓΜΑΤΙΚΑ κλειδιά χαρακτηριστικών της κατηγορίας («πολύ φωτεινό δωμάτιο» → Φωτεινότητα ≥ 3500).
 * Ζει στον πίνακα AdvisorGuide και ανανεώνεται μόνος του από την εργασία advisor-guides (guides-build.ts) όταν μπει νέα
 * κατηγορία ή αλλάξουν τα κλειδιά της. Το guides.json (πρώτη έκδοση, 6/11) μένει εφεδρεία για όσες λείπουν από τη βάση.
 */
import data from "./guides.json";
import { db } from "@/lib/db";
import { swr } from "@/lib/cache/swr";
import type { Op } from "./spec-criteria";

export interface GuideRule { when: string; keys: string[]; op: Op; value: number | string; why: string }
export interface CategoryGuide { name: string; slug: string; keysHash: string; guide: string; rules: GuideRule[] }

const FILE = data as unknown as Record<string, CategoryGuide>;

const all = swr(async (): Promise<Record<string, CategoryGuide>> => {
  // χωρίς τον πίνακα (SQL δεν τρέχτηκε ακόμη) → μόνο το αρχείο
  const rows = await db.advisorGuide.findMany({ select: { categoryId: true, name: true, slug: true, keysHash: true, guide: true, rules: true } }).catch(() => []);
  return { ...FILE, ...Object.fromEntries(rows.map((r) => [r.categoryId, { ...r, rules: r.rules as unknown as GuideRule[] }])) };
}, 10 * 60_000);
/** Μετά από νέα εκπαίδευση: το επόμενο αίτημα διαβάζει φρέσκα. */
export const resetGuides = () => all.reset();

/** Για το prompt: ο οδηγός κάθε επιλεγμένης κατηγορίας (κενό αν καμία δεν έχει). */
export async function guidesText(categoryIds: string[]): Promise<string> {
  const g = await all();
  return categoryIds.map((id) => g[id]).filter((x): x is CategoryGuide => !!x).map((x) => `${x.name.toUpperCase()}\n${x.guide}`).join("\n");
}

/** Για τη χαρτογράφηση αναγκών: οι κανόνες «κατάσταση → κριτήριο» των επιλεγμένων κατηγοριών. */
export async function guideRules(categoryIds: string[]): Promise<GuideRule[]> {
  const g = await all();
  return categoryIds.flatMap((id) => g[id]?.rules ?? []);
}
