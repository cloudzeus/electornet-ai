"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowRight, Loader2, MailCheck, Search } from "lucide-react";
import { isValidAfm } from "@/lib/aade/afm-core";
import { RegistryCard, type RegistryInfo } from "./RegistryCard";

const field = "w-full rounded-xl border border-eu-ink/15 bg-white px-3.5 py-3 text-eu-ink text-[length:var(--fs-15)] outline-none focus-visible:border-eu-blue focus-visible:ring-2 focus-visible:ring-eu-blue/25";
const label = "grid gap-1.5 text-eu-ink-2 text-[length:var(--fs-13)] font-medium";
const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-eu-blue px-5 py-3 font-bold text-white text-[length:var(--fs-15)] disabled:opacity-45 disabled:cursor-not-allowed hover:bg-eu-blue-dark";

type Step = { kind: "form" } | { kind: "sent"; email: string; hours: number };

export function B2bApplyForm() {
  const [afm, setAfm] = useState(""), [first, setFirst] = useState(""), [last, setLast] = useState("");
  const [email, setEmail] = useState(""), [phone, setPhone] = useState(""), [terms, setTerms] = useState(false);
  const [info, setInfo] = useState<RegistryInfo | null>(null);
  const [afmErr, setAfmErr] = useState<string | null>(null), [err, setErr] = useState<string | null>(null);
  const [checking, startCheck] = useTransition();
  const [sending, startSend] = useTransition();
  const [step, setStep] = useState<Step>({ kind: "form" });

  const afmReady = isValidAfm(afm);
  // χωρίς ελεγμένο ΑΦΜ δεν υποβάλλεται τίποτα: όταν η ΑΑΔΕ δεν απαντά, το κουμπί μένει ανενεργό
  const canSend = !!info && !!first.trim() && !!last.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && phone.replace(/\D+/g, "").length >= 10 && terms;

  function check() {
    setAfmErr(null); setInfo(null);
    startCheck(async () => {
      const r = await fetch(`/api/aade/vat?afm=${encodeURIComponent(afm)}`).then((x) => x.json()).catch(() => null);
      if (!r?.ok) { setAfmErr(r?.code === "NOT_FOUND" ? "Το ΑΦΜ δεν βρέθηκε στο μητρώο της ΑΑΔΕ." : "Δεν μπορέσαμε να ελέγξουμε το ΑΦΜ τώρα — δοκίμασε ξανά σε λίγο."); return; }
      const c = r.company as RegistryInfo & { stopDate: string | null };
      if (!c.isActive || c.stopDate) { setAfmErr("Το μητρώο δεν δείχνει ενεργή επιχείρηση με αυτό το ΑΦΜ."); return; }
      setInfo({ afm: c.afm, name: c.name, profession: c.profession, address: c.address, zip: c.zip, city: c.city, doyDescr: c.doyDescr, foundingDate: c.foundingDate, isActive: true });
    });
  }

  if (step.kind === "sent") return (
    <div className="grid gap-4 rounded-2xl border border-eu-ink/10 bg-white p-6">
      <MailCheck className="size-10 text-eu-blue" aria-hidden />
      <h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-24)]">Έλεγξε το email σου</h2>
      <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">Στείλαμε σύνδεσμο επιβεβαίωσης στο <b className="text-eu-ink break-all">{step.email}</b>. Πάτα τον μέσα σε {step.hours} ώρες για να φτάσει η αίτηση στο τμήμα χονδρικής. Μέχρι τότε δεν κρατάμε τα στοιχεία της επιχείρησης.</p>
      <ol className="m-0 grid gap-2 pl-5 text-eu-ink-3 text-[length:var(--fs-14)]">
        <li>Πατάς τον σύνδεσμο στο email</li>
        <li>Ελέγχουμε την αίτηση — μία εργάσιμη ημέρα</li>
        <li>Σου στέλνουμε σύνδεσμο για να ορίσεις κωδικό</li>
      </ol>
    </div>
  );

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault(); if (!canSend) return;
        startSend(async () => {
          setErr(null);
          const r = await fetch("/api/epaggelmaties/apply", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ afm, firstName: first, lastName: last, email, phone, acceptTerms: terms }) }).then((x) => x.json()).catch(() => null);
          if (r?.ok) setStep({ kind: "sent", email: r.sentTo, hours: r.hours });
          else setErr(r?.error ?? "Η αίτηση δεν στάλθηκε. Δοκίμασε ξανά σε λίγο.");
        });
      }}
    >
      <label className={label}>
        ΑΦΜ της επιχείρησης
        <span className="flex gap-2">
          <input value={afm} onChange={(e) => { setAfm(e.target.value.replace(/\D+/g, "").slice(0, 9)); setInfo(null); setAfmErr(null); }} inputMode="numeric" autoComplete="off" required aria-describedby={afmErr ? "afm-err" : undefined} className={`${field} font-mono tabular-nums tracking-[0.04em]`} />
          <button type="button" onClick={check} disabled={!afmReady || checking} className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-eu-ink/15 bg-white px-4 font-bold text-eu-ink text-[length:var(--fs-14)] disabled:opacity-45">
            {checking ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}Έλεγχος
          </button>
        </span>
      </label>
      {afmErr && <p id="afm-err" role="alert" className="m-0 rounded-xl bg-eu-red/10 px-3.5 py-2.5 font-medium text-eu-red text-[length:var(--fs-14)]">{afmErr}</p>}
      {info && <RegistryCard info={info} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Όνομα<input value={first} onChange={(e) => setFirst(e.target.value)} autoComplete="given-name" required className={field} /></label>
        <label className={label}>Επώνυμο<input value={last} onChange={(e) => setLast(e.target.value)} autoComplete="family-name" required className={field} /></label>
        <label className={label}>Email επικοινωνίας<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" required className={field} /></label>
        <label className={label}>Τηλέφωνο<input value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" autoComplete="tel" required className={field} /></label>
      </div>

      <label className="flex items-start gap-2.5 text-eu-ink-3 text-[length:var(--fs-14)]">
        <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-eu-blue" />
        <span>Αποδέχομαι τους <Link href="/oroi-chrisis" className="text-eu-blue font-medium underline">όρους χρήσης</Link> και την <Link href="/aporrito" className="text-eu-blue font-medium underline">πολιτική απορρήτου</Link>.</span>
      </label>

      {err && <p role="alert" className="m-0 rounded-xl bg-eu-red/10 px-3.5 py-2.5 font-medium text-eu-red text-[length:var(--fs-14)]">{err}</p>}
      <button type="submit" disabled={!canSend || sending} className={`${primary} w-full`}>
        {sending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <ArrowRight className="size-5" aria-hidden />}Υποβολή αίτησης
      </button>
      {!info && <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Πρώτα έλεγξε το ΑΦΜ — η επωνυμία, η έδρα και η Δ.Ο.Υ. έρχονται από το μητρώο.</p>}
    </form>
  );
}
