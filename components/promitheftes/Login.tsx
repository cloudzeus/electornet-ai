"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { finishLogin, startLogin } from "@/app/promitheftes/actions";
import { btn, Callout } from "@/components/synergaton/ui";
import { inputCls } from "@/components/synergaton/wizard";

/** Είσοδος με 6 ψηφία στο email. Με σύνδεσμο από την πρόσκληση δεν γράφει ούτε το email του. */
export function Login({ link, masked, next, test }: { link: string | null; masked: string | null; next: string; test: boolean }) {
  const router = useRouter();
  const [useLink, setUseLink] = useState(!!link && !!masked);
  const [email, setEmail] = useState("");
  const [challenge, setChallenge] = useState<{ id: string; masked: string } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(link && !masked ? "Ο σύνδεσμος της πρόσκλησης δεν ισχύει πια, αλλά μπορείτε να μπείτε κανονικά με το email σας." : null);
  const [again, setAgain] = useState(false);
  const [busy, start] = useTransition();
  const codeRef = useRef<HTMLInputElement>(null);
  // όσο τρέχει η αποστολή το πεδίο είναι κλειδωμένο και δεν δέχεται focus
  useEffect(() => { if (challenge && !busy) codeRef.current?.focus(); }, [challenge, busy]);

  const ask = () => start(async () => {
    setErr(null);
    const r = await startLogin(useLink && link ? { link } : { email });
    if (!r.ok) { setErr(r.error); if (useLink) setUseLink(false); return; }
    setCode(""); setChallenge({ id: r.challengeId, masked: r.masked });
  });
  const enter = (c: string) => start(async () => {
    if (!challenge) return;
    setErr(null);
    const r = await finishLogin(challenge.id, c);
    if (r.ok) { router.replace(next); router.refresh(); return; }
    setErr(r.error); setCode("");
    if (r.restart) setChallenge(null);
  });

  const small = "m-0 text-eu-ink-3 text-[length:var(--fs-15)] leading-relaxed";
  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <h2 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-24)] leading-tight">{challenge ? "Κοιτάξτε το email σας" : "Ας ξεκινήσουμε με έναν κωδικό"}</h2>
        <p className="m-0 text-eu-ink-2 text-[length:var(--fs-16)] leading-relaxed">
          {challenge ? <>{useLink ? <>Μόλις στείλαμε έναν κωδικό με 6 ψηφία στο <b className="wrap-anywhere text-eu-ink">{challenge.masked}</b>.</> : <>Αν το <b className="wrap-anywhere text-eu-ink">{challenge.masked}</b> είναι καταχωρημένο σε εμάς, θα λάβετε εκεί έναν κωδικό με 6 ψηφία.</>} Ανοίξτε το μήνυμα και γράψτε τον εδώ. Έχετε 10 λεπτά στη διάθεσή σας.</>
            : useLink ? <>Για να είμαστε σίγουροι ότι μπαίνετε εσείς, θα σας στείλουμε έναν κωδικό με 6 ψηφία στο <b className="wrap-anywhere text-eu-ink">{masked}</b>, εκεί όπου λάβατε και την πρόσκλησή μας.</>
            : "Γράψτε το email στο οποίο λάβατε την πρόσκλησή μας και θα σας στείλουμε εκεί έναν κωδικό με 6 ψηφία για να μπείτε."}
        </p>
      </div>
      {test && <Callout tone="warn">Δοκιμαστική λειτουργία: ο κωδικός πηγαίνει στο email δοκιμών της Euronics.</Callout>}
      {err && <Callout tone="bad">{err}</Callout>}
      {again && !err && <Callout tone="good">Ζητήσαμε καινούργιο κωδικό. Γράψτε αυτόν που θα έρθει τελευταίος.</Callout>}
      {!challenge ? (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          {!useLink && <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-16)]">Το email σας<input type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls()} /></label>}
          <button type="submit" disabled={busy || (!useLink && !email.trim())} className={`${btn("primary", "lg")} w-full`}>{busy && <Loader2 className="size-5 animate-spin" aria-hidden />}Στείλτε μου τον κωδικό</button>
          <p className={small}>Δεν χρειάζεται να φτιάξετε λογαριασμό ούτε να θυμάστε κάποιον κωδικό για την επόμενη φορά.</p>
        </form>
      ) : (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); enter(code); }}>
          <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-16)]">Ο κωδικός που λάβατε
            <input ref={codeRef} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} disabled={busy} aria-describedby="otp-help"
              onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) enter(v); }}
              className={`${inputCls()} min-h-16 text-center font-heading font-extrabold tabular-nums tracking-[0.35em] text-eu-navy text-[length:var(--fs-28)]`} />
          </label>
          <button type="submit" disabled={busy || code.length !== 6} className={`${btn("primary", "lg")} w-full`}>{busy && <Loader2 className="size-5 animate-spin" aria-hidden />}Μπείτε στη σελίδα σας</button>
          <div id="otp-help" className="grid gap-3 border-t border-eu-line pt-4">
            <p className={small}><b className="text-eu-ink">Δεν τον βρίσκετε;</b> Μερικές φορές αργεί ένα δυο λεπτά ή καταλήγει στα ανεπιθύμητα. Αν δεν είναι ούτε εκεί, σας στέλνουμε άλλον.</p>
            <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => { setAgain(true); ask(); }} className={btn("secondary")}>Στείλτε μου άλλον κωδικό</button><button type="button" disabled={busy} onClick={() => { setChallenge(null); setUseLink(false); setErr(null); setAgain(false); }} className={btn("ghost")}>Έχω άλλο email</button></div>
          </div>
        </form>
      )}
    </div>
  );
}
