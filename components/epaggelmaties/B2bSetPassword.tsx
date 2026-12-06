"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { KeyRound, Loader2 } from "lucide-react";

const field = "w-full rounded-xl border border-eu-ink/15 bg-white px-3.5 py-3 text-eu-ink text-[length:var(--fs-15)] outline-none focus-visible:border-eu-blue focus-visible:ring-2 focus-visible:ring-eu-blue/25";
const label = "grid gap-1.5 text-eu-ink-2 text-[length:var(--fs-13)] font-medium";

/** Ο κωδικός θέλει 8+ χαρακτήρες με γράμματα και αριθμούς — ίδιος κανόνας με το `passwordOk`. */
const strong = (p: string) => p.length >= 8 && /[A-Za-zΑ-Ωα-ω]/.test(p) && /\d/.test(p);

export function B2bSetPassword({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const [p, setP] = useState(""), [c, setC] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ok = strong(p) && p === c;
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault(); if (!ok) return;
        start(async () => {
          setErr(null);
          const r = await fetch("/api/epaggelmaties/kodikos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password: p }) }).then((x) => x.json()).catch(() => null);
          if (r?.ok) { router.replace("/eisodos?b2b=ready"); router.refresh(); }
          else setErr(r?.error ?? "Ο κωδικός δεν αποθηκεύτηκε. Δοκίμασε ξανά.");
        });
      }}
    >
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <label className={label}>Νέος κωδικός<input value={p} onChange={(e) => setP(e.target.value)} type="password" autoComplete="new-password" required className={field} /></label>
      <label className={label}>Επανάληψη κωδικού<input value={c} onChange={(e) => setC(e.target.value)} type="password" autoComplete="new-password" required className={field} /></label>
      <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Τουλάχιστον 8 χαρακτήρες, με γράμματα και αριθμούς.{p && !strong(p) ? " Ο κωδικός δεν είναι ακόμη αρκετός." : ""}{c && p !== c ? " Οι δύο κωδικοί δεν ταιριάζουν." : ""}</p>
      {err && <p role="alert" className="m-0 rounded-xl bg-eu-red/10 px-3.5 py-2.5 font-medium text-eu-red text-[length:var(--fs-14)]">{err}</p>}
      <button type="submit" disabled={!ok || pending} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-eu-blue px-5 py-3 font-bold text-white text-[length:var(--fs-15)] disabled:opacity-45 hover:bg-eu-blue-dark">
        {pending ? <Loader2 className="size-5 animate-spin" aria-hidden /> : <KeyRound className="size-5" aria-hidden />}Αποθήκευση κωδικού
      </button>
    </form>
  );
}
