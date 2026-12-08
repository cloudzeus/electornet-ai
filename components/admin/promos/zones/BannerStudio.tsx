"use client";

import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { BannerEditor } from "@/components/admin/promos/BannerEditor";

/**
 * Ο editor του banner σε παράθυρο πάνω από τις «Ζώνες»: σχεδιάζεις χωρίς να φύγεις από την οθόνη.
 * Κλείσιμο με αλλαγές που δεν αποθηκεύτηκαν ρωτά πρώτα.
 */
export function BannerStudio({ closeHref, ...editor }: { closeHref: string } & Omit<ComponentProps<typeof BannerEditor>, "closeHref" | "onDirty">) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const dirty = useRef(false);
  const [ask, setAsk] = useState(false);
  const onDirty = useCallback((v: boolean) => { dirty.current = v; }, []);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    // μία κύλιση: της σελίδας από πίσω κλειδώνει όσο είναι ανοιχτό το παράθυρο
    const root = document.documentElement, was = root.style.overflow; root.style.overflow = "hidden";
    return () => { root.style.overflow = was; };
  }, []);
  const leave = () => { router.replace(closeHref, { scroll: false }); router.refresh(); };
  const close = () => (dirty.current ? setAsk(true) : leave());
  return (
    <dialog ref={ref} data-help="studio.window" aria-label="Επεξεργασία banner" /* δεύτερο Esc κλείνει το dialog χωρίς cancel: το ξανανοίγουμε, αλλιώς μένει αόρατο με κλειδωμένη σελίδα */ onClose={() => ref.current?.showModal()} onCancel={(e) => { e.preventDefault(); if (ask) setAsk(false); else close(); }}
      className="eu-admin m-auto w-[calc(100vw-1.5rem)] h-[calc(100dvh-1.5rem)] max-w-none max-h-none rounded-md p-0 bg-eu-surface text-eu-ink backdrop:bg-eu-ink/60 shadow-[var(--shadow-overlay)] overflow-hidden">
      <div className="relative h-full overflow-x-hidden overflow-y-auto p-3">
        <BannerEditor {...editor} closeHref={closeHref} onDirty={onDirty} />
      </div>
      <button type="button" onClick={close} aria-label="Κλείσιμο" title="Κλείσιμο (Esc)" className="absolute top-2 right-3 z-40 grid place-items-center size-10 rounded-full bg-white border border-eu-line text-eu-ink-2 hover:border-eu-navy cursor-pointer"><X className="size-5" aria-hidden /></button>
      {ask && (
        <div role="alertdialog" aria-labelledby="studio-ask" className="absolute inset-0 z-50 grid place-items-center bg-eu-ink/40 p-4">
          <div className="grid gap-3 w-[min(26rem,100%)] rounded-md bg-white p-4 shadow-[var(--shadow-overlay)]">
            <p id="studio-ask" className="m-0 font-bold text-eu-ink text-[length:var(--fs-15)]">Έχεις αλλαγές που δεν αποθηκεύτηκαν. Να κλείσει χωρίς αποθήκευση;</p>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={leave} className="rounded-full border-2 border-eu-line bg-white text-eu-red font-bold text-[length:var(--fs-13)] px-4 min-h-10 hover:border-eu-red cursor-pointer">Κλείσιμο χωρίς αποθήκευση</button>
              <button type="button" autoFocus onClick={() => setAsk(false)} className="rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-13)] px-4 min-h-10 hover:bg-eu-blue cursor-pointer">Συνέχεια επεξεργασίας</button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
