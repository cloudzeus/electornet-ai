"use client";
import { useEffect, useRef } from "react";

const LIM = { l: [9, 24], r: [12, 32] } as const;

/** Οι δύο διαχωριστικές γραμμές ενός editor τριών στηλών: σύρεις (ή βελάκια) και αλλάζει το πλάτος της πλαϊνής στήλης.
 * Γράφει τα --pane-l / --pane-r του πλαισίου (.eu-studio-frame) και τα θυμάται στον browser. Μπαίνει ως παιδί του πλαισίου. */
export function PaneResizer({ id, l = 11, r = 14.5 }: { /** κλειδί μνήμης ανά editor */ id: string; l?: number; r?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const w = useRef({ l, r });
  const apply = (save = true) => {
    const f = ref.current?.parentElement;
    if (!f) return;
    f.style.setProperty("--pane-l", `${w.current.l}rem`); f.style.setProperty("--pane-r", `${w.current.r}rem`);
    if (save) try { localStorage.setItem(`eu-panes-${id}`, JSON.stringify(w.current)); } catch { /* ιδιωτική περιήγηση */ }
  };
  const set = (side: "l" | "r", v: number) => { w.current = { ...w.current, [side]: Math.round(Math.min(LIM[side][1], Math.max(LIM[side][0], v)) * 4) / 4 }; apply(); };
  useEffect(() => {
    try { const s = JSON.parse(localStorage.getItem(`eu-panes-${id}`) ?? "null"); if (s && s.l >= LIM.l[0] && s.l <= LIM.l[1] && s.r >= LIM.r[0] && s.r <= LIM.r[1]) { w.current = { l: s.l, r: s.r }; apply(false); } } catch { /* άκυρη τιμή: μένουν τα προεπιλεγμένα */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const drag = (side: "l" | "r") => (e: React.PointerEvent) => {
    e.preventDefault();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, x0 = e.clientX, w0 = w.current[side];
    const move = (ev: PointerEvent) => set(side, w0 + ((ev.clientX - x0) / rem) * (side === "l" ? 1 : -1));
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); document.body.style.removeProperty("cursor"); document.body.style.removeProperty("user-select"); };
    document.body.style.cursor = "col-resize"; document.body.style.userSelect = "none";
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const grip = (side: "l" | "r", label: string) => (
    <span role="separator" aria-orientation="vertical" aria-label={label} title="Σύρε για να αλλάξεις πλάτος. Διπλό κλικ: αρχικό πλάτος." tabIndex={0} data-side={side} className="eu-pane-grip"
      onPointerDown={drag(side)} onDoubleClick={() => set(side, side === "l" ? l : r)}
      onKeyDown={(e) => { const d = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0; if (d) { e.preventDefault(); set(side, w.current[side] + d * (side === "l" ? 1 : -1)); } }} />
  );
  return <span ref={ref} data-help="studio.resize" className="contents">{grip("l", "Πλάτος στήλης στοιχείων")}{grip("r", "Πλάτος στήλης ρυθμίσεων")}</span>;
}
