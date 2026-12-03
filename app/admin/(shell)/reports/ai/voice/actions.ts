"use server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/rbac/guard";
import { audit } from "@/lib/rbac/audit";
import { prewarmPresets, deletePhrase, speak, getVoiceConfig } from "@/lib/voice/tts";
import { billed, markupFor } from "@/lib/ai/pricing";

/** Οι admins βλέπουν χρεωμένο κόστος (με markup)· ο Super Admin το κόστος παρόχου. */
async function shown(user: { roles: string[] }, costUsd: number) {
  return user.roles.includes("super-admin") ? costUsd : billed(costUsd, await markupFor((await getVoiceConfig()).ttsModel));
}

export async function prewarm(force: boolean) {
  const user = await requirePermission("reports.read");
  const r = await prewarmPresets(force);
  await audit(user.id, "voice.prewarm", "VoicePhrase", "*", null, { generated: r.filter((x) => x.ok && !x.cached).length, cached: r.filter((x) => x.cached).length, failed: r.filter((x) => !x.ok).length, costUsd: r.reduce((a, x) => a + x.costUsd, 0) });
  revalidatePath("/admin/reports/ai/voice");
  return { generated: r.filter((x) => x.ok && !x.cached).length, cached: r.filter((x) => x.cached).length, failed: r.filter((x) => !x.ok).length, costUsd: await shown(user, r.reduce((a, x) => a + x.costUsd, 0)) };
}

export async function removePhrase(id: string) {
  const user = await requirePermission("reports.read");
  await deletePhrase(id);
  await audit(user.id, "voice.phrase.delete", "VoicePhrase", id, null, null);
  revalidatePath("/admin/reports/ai/voice");
}

/** Try a custom phrase (goes through the cache like any storefront call). */
export async function tryPhrase(text: string) {
  const user = await requirePermission("reports.read");
  const r = await speak(text);
  revalidatePath("/admin/reports/ai/voice");
  return r ? { ok: true as const, url: r.url, cached: r.cached, costUsd: await shown(user, r.costUsd), durationMs: r.durationMs } : { ok: false as const };
}
