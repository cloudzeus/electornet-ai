"use client";
import { useEffect, useRef } from "react";

/** Λεπτή κίτρινη μπάρα στο πάνω μέρος της οθόνης που δείχνει πόσο άρθρο έχει διαβαστεί. Το πλάτος αλλάζει με JS (η CSP απαγορεύει inline styles). */
export function ReadingProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onScroll = () => {
      const d = document.documentElement;
      const max = d.scrollHeight - d.clientHeight;
      el.style.transform = `scaleX(${max > 0 ? Math.min(1, d.scrollTop / max) : 0})`;
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll, { passive: true });
    return () => { removeEventListener("scroll", onScroll); removeEventListener("resize", onScroll); };
  }, []);
  return (
    <div aria-hidden className="fixed inset-x-0 top-0 z-50 h-[3px] pointer-events-none">
      <div ref={ref} className="h-full w-full origin-left scale-x-0 bg-eu-yellow" />
    </div>
  );
}
