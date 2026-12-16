"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2, MailCheck } from "lucide-react";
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
  const [err, setErr] = useState<string | null>(link && !masked ? "Ο σύνδεσμος δεν ισχύει πια. Γράψτε το email σας για να σας στείλουμε κωδικό." : null);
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

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-32)] leading-tight">{challenge ? "Γράψτε τον κωδικό" : "Είσοδος"}</h1>
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-16)]">
          {challenge ? <>{useLink ? "Τον στείλαμε στο" : "Αν το email είναι καταχωρημένο σε εμάς, ο κωδικός ήρθε στο"} <b className="wrap-anywhere text-eu-ink">{challenge.masked}</b>. Ισχύει για 10 λεπτά.</>
            : useLink ? <>Θα στείλουμε έναν κωδικό στο <b className="wrap-anywhere text-eu-ink">{masked}</b>. Εκεί λάβατε και την πρόσκληση.</> : "Γράψτε το email στο οποίο λάβατε την πρόσκλησή μας. Θα σας στείλουμε έναν κωδικό μίας χρήσης."}
        </p>
      </div>
      {test && <Callout tone="warn">Δοκιμαστική λειτουργία: ο κωδικός πηγαίνει στο email δοκιμών της Euronics.</Callout>}
      {err && <Callout tone="bad">{err}</Callout>}
      {!challenge ? (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          {!useLink && <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Email<input type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls()} /></label>}
          <button type="submit" disabled={busy || (!useLink && !email.trim())} className={`${btn("primary", "lg")} w-full`}>{busy && <Loader2 className="size-5 animate-spin" aria-hidden />}Στείλτε μου κωδικό</button>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">Δεν είστε ο σωστός άνθρωπος; Μπείτε και δώστε μας το email του συναδέλφου σας. Δεν χρειάζεται λογαριασμός.</p>
        </form>
      ) : (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); enter(code); }}>
          <label className="grid gap-1.5 font-bold text-eu-ink text-[length:var(--fs-15)]">Κωδικός 6 ψηφίων
            <input ref={codeRef} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={code} disabled={busy} aria-describedby="otp-help"
              onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); if (v.length === 6) enter(v); }}
              className={`${inputCls()} min-h-16 text-center font-heading font-extrabold tabular-nums tracking-[0.35em] text-eu-navy text-[length:var(--fs-28)]`} />
          </label>
          <p id="otp-help" className="m-0 flex items-center gap-2 text-eu-ink-3 text-[length:var(--fs-14)]"><MailCheck className="size-4 shrink-0" aria-hidden />Δεν ήρθε; Δείτε και στα ανεπιθύμητα.</p>
          <button type="submit" disabled={busy || code.length !== 6} className={`${btn("primary", "lg")} w-full`}>{busy && <Loader2 className="size-5 animate-spin" aria-hidden />}Είσοδος</button>
          <div className="flex flex-wrap justify-between gap-2"><button type="button" disabled={busy} onClick={ask} className={btn("ghost")}>Στείλτε νέο κωδικό</button><button type="button" disabled={busy} onClick={() => { setChallenge(null); setUseLink(false); setErr(null); }} className={btn("ghost")}>Άλλο email</button></div>
        </form>
      )}
    </div>
  );
}
