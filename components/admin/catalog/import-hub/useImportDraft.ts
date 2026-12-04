"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DraftProgress, DraftState } from "@/lib/catalog/import-hub/draft-core";

export type DraftPayload = { state: DraftState; step: number; progress: DraftProgress | null };
export type DraftMatch = { id: string; step: number; updatedAt: string; updatedBy: string | null };
export type DraftStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; at: string } | { kind: "error"; message: string };

const API = "/api/admin/catalog/import-drafts";
const DEBOUNCE = 1200;

const hashOf = async (f: File) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", await f.arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join("");

/**
 * Αυτόματη αποθήκευση της δουλειάς του οδηγού στον server (ImportDraft). Το αρχείο ανεβαίνει μία φορά (στην πρώτη
 * αποθήκευση)· μετά μόνο οι επιλογές, με καθυστέρηση 1,2″ από την τελευταία αλλαγή. Για αρχείο που έχει ήδη δουλειά
 * (ίδιο περιεχόμενο) δεν σώζει τίποτα μέχρι να διαλέξει ο χρήστης «Συνέχεια» ή «Ξεκίνα από την αρχή».
 */
export function useImportDraft(file: File | null, payload: DraftPayload | null) {
  const [id, setId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [match, setMatch] = useState<DraftMatch | null>(null);
  const [status, setStatus] = useState<DraftStatus>({ kind: "idle" });
  const fileSeq = useRef(0), creating = useRef(false), lastSent = useRef("");

  /** Νέο αρχείο από τον χρήστη: υπάρχει ήδη δουλειά γι' αυτό; */
  const checkFile = useCallback(async (f: File) => {
    const seq = ++fileSeq.current;
    setId(null); setReady(false); setMatch(null); setStatus({ kind: "idle" }); lastSent.current = "";
    try {
      const r = await fetch(`${API}?hash=${await hashOf(f)}`);
      const j = r.ok ? await r.json() : { draft: null };
      if (seq !== fileSeq.current) return;
      if (j.draft) setMatch(j.draft); else setReady(true);
    } catch { if (seq === fileSeq.current) setReady(true); }
  }, []);
  /** Συνέχεια μιας δουλειάς (από τη λίστα ή από το «Υπάρχει δουλειά»): οι επόμενες αποθηκεύσεις πάνε σε αυτήν. */
  const adopt = useCallback((draftId: string) => { fileSeq.current++; setMatch(null); setId(draftId); setReady(true); lastSent.current = ""; }, []);
  /** «Ξεκίνα από την αρχή»: η παλιά δουλειά του ίδιου αρχείου αντικαθίσταται από τη νέα. */
  const fresh = useCallback(() => { if (match) adopt(match.id); }, [match, adopt]);
  /** Τέλος (δημιουργία έγινε): η δουλειά φεύγει από τα «Σε εξέλιξη». */
  const finish = useCallback(() => {
    if (id) void fetch(`${API}/${id}`, { method: "DELETE" }).catch(() => {});
    setId(null); setReady(false); setStatus({ kind: "idle" });
  }, [id]);

  const body = payload ? JSON.stringify(payload) : "";
  useEffect(() => {
    if (!ready || !file || !body || body === lastSent.current) return;
    const t = setTimeout(async () => {
      if (creating.current) return;
      setStatus({ kind: "saving" });
      try {
        let r: Response;
        if (id) r = await fetch(`${API}/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body });
        else {
          creating.current = true;
          const fd = new FormData(); fd.set("file", file); fd.set("body", body);
          r = await fetch(API, { method: "POST", body: fd }).finally(() => { creating.current = false; });
        }
        const j = await r.json().catch(() => ({}));
        if (r.status === 404) { setId(null); lastSent.current = ""; return; } // σβήστηκε από αλλού: η επόμενη αλλαγή τη φτιάχνει ξανά
        if (!r.ok) throw new Error(j.error ?? "Η αποθήκευση απέτυχε.");
        if (!id && j.id) setId(j.id);
        lastSent.current = body;
        setStatus({ kind: "saved", at: j.updatedAt ?? new Date().toISOString() });
      } catch (e) { setStatus({ kind: "error", message: (e as Error).message || "Η αποθήκευση απέτυχε." }); }
    }, DEBOUNCE);
    return () => clearTimeout(t);
  }, [ready, file, body, id]);

  return { id, status, match, checkFile, adopt, fresh, finish };
}

/** Η δουλειά (επιλογές + αρχείο) για «Συνέχεια» από τη λίστα. */
export async function fetchDraft(id: string): Promise<{ state: DraftState; step: number; file: File } | { error: string }> {
  try {
    const [s, f] = await Promise.all([fetch(`${API}/${id}`), fetch(`${API}/${id}?file=1`)]);
    if (!s.ok || !f.ok) return { error: s.status === 404 || f.status === 404 ? "Η δουλειά δεν υπάρχει πια (σβήστηκε ή ολοκληρώθηκε)." : "Η δουλειά δεν φορτώθηκε — δοκίμασε ξανά." };
    const meta = await s.json();
    return { state: meta.state as DraftState, step: meta.step as number, file: new File([await f.blob()], meta.fileName, { type: meta.fileType }) };
  } catch { return { error: "Η δουλειά δεν φορτώθηκε — δοκίμασε ξανά." }; }
}

/** Μόνο οι επιλογές (για «Συνέχεια» στο ίδιο αρχείο που μόλις ανέβηκε). */
export async function fetchDraftState(id: string): Promise<{ state: DraftState; step: number } | { error: string }> {
  try {
    const s = await fetch(`${API}/${id}`);
    if (!s.ok) return { error: "Η δουλειά δεν φορτώθηκε — δοκίμασε ξανά." };
    const meta = await s.json();
    return { state: meta.state as DraftState, step: meta.step as number };
  } catch { return { error: "Η δουλειά δεν φορτώθηκε — δοκίμασε ξανά." }; }
}
