import "server-only";
import { chat, getAi, overBudget, parseJson } from "@/lib/ai/openrouter";
import { UserError } from "@/lib/catalog/foreign-import/core";
import { SPEC_AI_SYSTEM, readSpecAi, specAiUser, type SpecAiAsk, type SpecAiPick } from "./spec-ai-core";

/** Γιατί η «Πρόταση AI» δεν γίνεται τώρα (στα ελληνικά), ή null όταν γίνεται. */
export async function aiOffReason(): Promise<string | null> {
  const cfg = await getAi().catch(() => null);
  if (!cfg) return "Το AI δεν έχει ρυθμιστεί (Ρυθμίσεις → AI).";
  if (await overBudget(cfg).catch(() => false)) return "Το ημερήσιο όριο κόστους του AI έχει εξαντληθεί — δοκίμασε αύριο.";
  return null;
}

/**
 * Μία κλήση AI για ΜΙΑ ομάδα (μόνο όταν το ζητήσει ο χρήστης): στόχος → ετικέτα με λόγο και εμπιστοσύνη. Το κόστος καταγράφεται από
 * το `chat` (feature «spec-map»), όπως η πρόταση κατηγορίας. Ό,τι επιστρέφει είναι πρόταση — δεν εφαρμόζεται χωρίς «Δέξου».
 */
export async function suggestSpecMap(ask: SpecAiAsk): Promise<SpecAiPick[]> {
  const off = await aiOffReason();
  if (off) throw new UserError(off);
  const cfg = (await getAi())!;
  const r = await chat({ feature: "spec-map", messages: [{ role: "system", content: SPEC_AI_SYSTEM }, { role: "user", content: JSON.stringify(specAiUser(ask)) }], json: true, maxTokens: Math.max(cfg.maxTokens, 2000), reasoning: "low", timeoutMs: 45000 }).catch(() => null);
  const j = r ? parseJson<unknown>(r.text) : null;
  if (!j) throw new UserError("Το AI δεν απάντησε — δοκίμασε ξανά σε λίγο.");
  return readSpecAi(j, ask);
}
