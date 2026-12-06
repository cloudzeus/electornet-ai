"use client";
import { useTransition } from "react";
import { takeOver } from "@/app/admin/(shell)/rfp/actions";

/** Ανάληψη αιτήματος: ποιος το δουλεύει, ώστε να μην το πιάσουν δύο. */
export function Owner({ id, owner, mine }: { id: string; owner: string | null; mine: boolean }) {
  const [busy, start] = useTransition();
  return (
    <button type="button" disabled={busy} onClick={() => start(async () => { await takeOver(id, !mine); })}
      className="inline-flex min-h-11 items-center rounded-full border border-eu-line px-3 font-bold text-eu-ink-2 text-[length:var(--fs-14)] hover:border-eu-blue disabled:opacity-40">
      {mine ? "Το δουλεύω — αφήστε το" : owner ? `Χειριστής: ${owner} — ανάληψη` : "Ανάληψη"}
    </button>
  );
}
