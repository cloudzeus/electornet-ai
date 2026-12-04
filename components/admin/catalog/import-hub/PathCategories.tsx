"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { PathCategoryMapper, type PathItem } from "@/components/data-import/PathCategoryMapper";
import { Notice } from "@/components/data-import/ColumnQuestions";
import type { Choice } from "@/components/data-import/ChoiceSelect";
import type { PathCategory } from "@/lib/catalog/foreign-import/server";
import type { FileProfile } from "@/lib/catalog/foreign-import/path-ai-core";
import { CAT_SOURCE } from "@/lib/catalog/foreign-import/plan-core";

/** Ένα αίτημα «μόνο ανάγνωση» στο route κατηγοριών (what=paths | what=cells) με το αρχείο που είναι ήδη στον browser. */
export async function askCategories<T>(what: "paths" | "cells" | "enrich", file: File, sheet: string, headerRow: number, config: unknown, extra: Record<string, string> = {}): Promise<T | { error: string }> {
  const body = new FormData();
  body.set("file", file); body.set("sheet", sheet); body.set("headerRow", String(headerRow)); body.set("config", JSON.stringify(config)); body.set("what", what);
  for (const [k, v] of Object.entries(extra)) body.set(k, v);
  try {
    const r = await fetch("/api/admin/catalog/foreign-import/categories", { method: "POST", body });
    const j = await r.json().catch(() => null);
    return r.ok && j ? (j as T) : { error: String(j?.error ?? "Δεν φορτώθηκαν οι προτάσεις — δοκίμασε ξανά.") };
  } catch { return { error: "Η σύνδεση διακόπηκε — δοκίμασε ξανά." }; }
}

/** Διαδρομή του server → γραμμή του γενικού PathCategoryMapper (τεκμήρια σε απλά ελληνικά). */
export const toPathItem = (p: PathCategory): PathItem => ({
  key: p.key, trail: p.path.split(/\s*(?:>|›)\s*/).filter(Boolean), rows: p.rows, names: p.names, sure: p.sure, ...(p.memory ? { memory: true } : {}), ...(p.rag ? { similar: p.rag } : {}),
  candidates: p.candidates.map((c) => ({
    id: c.categoryId, label: c.label, share: c.share, evidence: c.kinds.map((k) => chipOf(k, c)), why: c.evidence,
    ...(c.coverage ? { coverage: c.coverage } : {}),
  })),
});
/** Chip τεκμηρίου: «Ίδιο όνομα» (η διαδρομή έχει το όνομα της κατηγορίας), «Συνώνυμο», «Χαρακτηριστικά N/M» (κάλυψη ετικετών). */
const chipOf = (k: PathCategory["candidates"][number]["kinds"][number], c: PathCategory["candidates"][number]) =>
  k === "path" && c.evidence.some((e) => e.startsWith("Ίδιο όνομα")) ? "Ίδιο όνομα"
    : k === "synonym" ? "Συνώνυμο"
    : k === "ai" ? "Ανάλυση αρχείου (AI)"
    : k === "specs" && c.coverage ? `Χαρακτηριστικά ${c.coverage.hit}/${c.coverage.of}`
    : CAT_SOURCE[k] ?? k;

/**
 * Euronics: κατηγορία ανά διαδρομή του προμηθευτή (βήμα 2). Φέρνει τις διαδρομές όλου του φύλλου (μόνο ανάγνωση) όταν αλλάξουν οι
 * στήλες κατηγορίας (`reloadKey`) και τις δίνει στον γονέα (`onPaths`) για να προεπιλέξει τις βέβαιες. Οι επιλογές ζουν στον γονέα.
 */
export function PathCategories({ file, sheet, headerRow, config, reloadKey, paths, onPaths, value, onChange, options, confirmed, onAccept, excluded, onExclude }: {
  /** «Εξαίρεση» διαδρομής: τα είδη της δεν εισάγονται */ excluded?: Set<string>; onExclude?: (key: string, on: boolean) => void;
  file: File | null; sheet: string; headerRow: number; config: () => unknown; reloadKey: string;
  paths: PathCategory[] | null; onPaths: (p: PathCategory[], memoryOn: boolean) => void;
  value: Record<string, string | null>; onChange: (key: string, id: string | null) => void; options: Choice[];
  /** ρητά επιβεβαιωμένες διαδρομές (μόνο αυτές γίνονται μνήμη) */ confirmed: Set<string>; onAccept: (keys: string[]) => void;
}) {
  const [state, setState] = useState<{ key: string; memoryOn?: boolean; error?: string; profile?: FileProfile | null; profileOff?: string } | null>(null);
  useEffect(() => {
    if (!file || !reloadKey) return;
    let off = false;
    askCategories<{ paths: PathCategory[]; memoryOn: boolean; profile?: FileProfile | null; profileOff?: string }>("paths", file, sheet, headerRow, config()).then((r) => {
      if (off) return;
      if ("error" in r) { setState({ key: reloadKey, error: r.error }); return; }
      setState({ key: reloadKey, memoryOn: r.memoryOn, profile: r.profile, profileOff: r.profileOff }); onPaths(r.paths, r.memoryOn);
    });
    return () => { off = true; };
    // config/onPaths αλλάζουν σε κάθε render· το αίτημα ξανατρέχει μόνο όταν αλλάξουν οι στήλες κατηγορίας
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, sheet, headerRow, reloadKey]);
  if (!file) return <Notice tone="warn">Χρειάζεται το αρχείο στον browser για τις προτάσεις ανά διαδρομή — ανέβασέ το ξανά στο βήμα 1.</Notice>;
  const now = state?.key === reloadKey ? state : null; // αποτέλεσμα για τις τωρινές στήλες· αλλιώς φορτώνει
  if (now?.error) return <Notice tone="bad">{now.error}</Notice>;
  if (!paths || now?.memoryOn === undefined) return <p role="status" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><Loader2 className="size-4 animate-spin" aria-hidden />Μαζεύω τα τεκμήρια κάθε διαδρομής και το AI διαβάζει όλο το αρχείο (έως ένα λεπτό)…</p>;
  const prof = now.profile;
  const profileNote = prof ? (
    <Notice tone="info" help="foreign.pathcats.profile">
      <b>Τι αρχείο είναι:</b> {prof.summary || "—"}{prof.roots.length ? <> Οι προτάσεις μένουν στα «{prof.roots.join("», «")}»· λέξεις ή χαρακτηριστικά που δείχνουν αλλού δεν προτείνονται. Οι προτάσεις «Ανάλυση αρχείου (AI)» θέλουν έλεγχο.</> : null}
    </Notice>
  ) : now.profileOff ? <Notice tone="warn" help="foreign.pathcats.profile">{now.profileOff}</Notice> : null;
  return <div className="grid gap-3">{profileNote}<PathCategoryMapper help="foreign.pathcats" paths={paths.map(toPathItem)} value={value} onChange={onChange} options={options} memoryOn={now.memoryOn} confirmed={confirmed} onAccept={onAccept} excluded={excluded} onExclude={onExclude} /></div>;
}
