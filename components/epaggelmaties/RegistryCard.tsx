import { Check } from "lucide-react";

export interface RegistryInfo {
  afm: string; name: string; profession: string | null; address: string | null;
  zip: string | null; city: string | null; doyDescr: string | null; foundingDate: string | null; isActive: boolean;
}

const row = (label: string, value: string | null) =>
  value ? (
    <div key={label} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2 border-t border-eu-ink/8 first:border-0">
      <dt className="m-0 text-eu-ink-3 text-[length:var(--fs-13)]">{label}</dt>
      <dd className="m-0 text-eu-ink text-[length:var(--fs-14)] font-medium break-words">{value}</dd>
    </div>
  ) : null;

/**
 * Η καρτέλα του μητρώου: η μία «ζωντανή» στιγμή της σελίδας. Δείχνει ότι τα στοιχεία της
 * επιχείρησης δεν τα γράφει ο χρήστης — έρχονται από την ΑΑΔΕ και είναι ελεγμένα.
 */
export function RegistryCard({ info }: { info: RegistryInfo }) {
  const seat = [info.address, [info.zip, info.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <section aria-label="Στοιχεία από το μητρώο ΑΑΔΕ" className="rounded-2xl border border-eu-ink/10 bg-white overflow-hidden">
      <header className="flex items-center justify-between gap-3 px-4 py-3 bg-eu-navy text-white">
        <span className="text-[length:var(--fs-12)] font-bold uppercase tracking-[0.08em] opacity-80">Μητρώο ΑΑΔΕ</span>
        <span className="font-mono tabular-nums text-[length:var(--fs-15)] tracking-[0.04em]">{info.afm}</span>
      </header>
      <div className="p-4 grid gap-1">
        <p className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)] leading-snug">{info.name}</p>
        <dl className="m-0 mt-2 grid">
          {row("Δραστηριότητα", info.profession)}
          {row("Έδρα", seat || null)}
          {row("Δ.Ο.Υ.", info.doyDescr)}
        </dl>
        {info.isActive && (
          <p className="m-0 mt-3 flex items-start gap-2 rounded-xl bg-eu-green/10 px-3 py-2 text-eu-green text-[length:var(--fs-13)] font-medium">
            <Check className="size-4 shrink-0 mt-0.5" aria-hidden />
            Ενεργή επιχείρηση — τα στοιχεία ήρθαν από το μητρώο
          </p>
        )}
      </div>
    </section>
  );
}
