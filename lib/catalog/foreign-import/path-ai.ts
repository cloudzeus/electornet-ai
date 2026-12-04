import "server-only";
import { createHash } from "node:crypto";
import { chat, getAi, parseJson } from "@/lib/ai/openrouter";
import { aiOffReason } from "@/lib/catalog/import-hub/spec-ai";
import { groupedCategories } from "@/lib/catalog/category-ai";
import { PATH_AI_SYSTEM, pathAiUser, readPathAi, type FileProfile, type PathAiAsk, type PathAiPick } from "./path-ai-core";

export type PathAiResult = { profile: FileProfile | null; picks: PathAiPick[]; /** γιατί δεν έγινε η ανάλυση (AI κλειστό, όριο, χωρίς απάντηση) */ off?: string };

// Ίδιο αρχείο (ίδιες διαδρομές + ονόματα) και ίδιο δέντρο → ίδια απάντηση: κάθε άνοιγμα της καρτέλας δεν ξαναπληρώνει.
// shortcut: μνήμη της διεργασίας (χάνεται σε restart/deploy) — αν το κόστος μετρήσει, να μπει στο ImportDraft.
const cache = new Map<string, { at: number; r: PathAiResult }>();
const TTL = 6 * 3600_000;

/**
 * Ανάλυση όλου του αρχείου: μία κλήση AI (feature «import-file-profile», καταγράφεται από το `chat`) για τον τομέα του αρχείου και
 * μία πρόταση κατηγορίας ανά διαδρομή. Μόνο ανάγνωση· αποτυχία ή κλειστό AI = οι κανονικές προτάσεις χωρίς αλλαγή.
 */
export async function profileFilePaths(asks: PathAiAsk[]): Promise<PathAiResult> {
  if (!asks.length) return { profile: null, picks: [] };
  const off = await aiOffReason();
  if (off) return { profile: null, picks: [], off };
  const options = await groupedCategories();
  if (!options.length) return { profile: null, picks: [], off: "Δεν υπάρχουν κατηγορίες με ομάδα χαρακτηριστικών." };
  const user = JSON.stringify(pathAiUser(options, asks));
  const key = createHash("sha1").update(user).digest("hex");
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.r;
  const cfg = (await getAi())!;
  const r = await chat({ feature: "import-file-profile", messages: [{ role: "system", content: PATH_AI_SYSTEM }, { role: "user", content: user }], json: true, maxTokens: Math.max(cfg.maxTokens, 6000), reasoning: "low", timeoutMs: 90000 }).catch((e) => { console.error("[import-file-profile]", e); return null; });
  const j = r ? parseJson<unknown>(r.text) : null;
  if (!j) return { profile: null, picks: [], off: "Το AI δεν απάντησε — οι προτάσεις είναι μόνο από τα τεκμήρια." };
  const out = readPathAi(j, options, asks);
  cache.set(key, { at: Date.now(), r: out });
  if (cache.size > 50) cache.delete(cache.keys().next().value!);
  return out;
}
