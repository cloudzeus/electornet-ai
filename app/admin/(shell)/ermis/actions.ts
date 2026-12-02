"use server";

import { requirePermission } from "@/lib/rbac/guard";
import { smartAdvisor, type AdvisorReply, type AdvisorState, type Turn } from "@/lib/advisor/engine";
import { getSettings } from "@/lib/cms/settings-server";

export interface TestTurn { q: string; thread: Turn[]; shown: string[]; state: AdvisorState | null; ai: boolean }
export type TestReply = { ok: true; reply: AdvisorReply; ms: number } | { ok: false; error: string; ms: number };

/**
 * Δοκιμή του Ερμή από τη διαχείριση: ίδια μηχανή με το site, αλλά ανεξάρτητα από τους διακόπτες «Απόκρυψη» και
 * «Απαντήσεις με AI» — τίποτα δεν φαίνεται σε πελάτη και δεν γράφεται στο ιστορικό συζητήσεων των πελατών.
 */
export async function askErmis(t: TestTurn): Promise<TestReply> {
  await requirePermission("marketing.advisor.write");
  const t0 = Date.now();
  const q = t.q.trim().slice(0, 500);
  if (!q) return { ok: false, error: "Γράψε μια ερώτηση", ms: 0 };
  const settings = await getSettings();
  try {
    const reply = await smartAdvisor(
      { q, thread: t.thread.slice(-12), shown: t.shown.slice(-12), state: t.state },
      { name: settings.advisor.name, kwhPrice: settings.site.commerce.kwhPrice, commerce: settings.site.commerce, ai: t.ai },
    );
    if (!reply) return { ok: false, error: "Ο κατάλογος δεν είναι διαθέσιμος· ο Ερμής δεν μπορεί να απαντήσει", ms: Date.now() - t0 };
    return { ok: true, reply, ms: Date.now() - t0 };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Σφάλμα", ms: Date.now() - t0 };
  }
}
