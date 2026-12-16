import { Badge } from "@/components/synergaton/ui";
import { dayOf, turnOf } from "@/lib/suppliers/core";
import { longDay } from "@/lib/suppliers/requests";

/** Η κατάσταση στα λόγια του προμηθευτή: τι περιμένουμε από εκείνον και πότε. */
export function StatePill({ status, dueAt }: { status: string; dueAt: Date }) {
  if (status === "done") return <Badge tone="good">Ολοκληρώθηκε, ευχαριστούμε</Badge>;
  if (turnOf(status) === "us") return <Badge tone="info">Το λάβαμε, το ελέγχουμε</Badge>;
  const late = dayOf(dueAt) < dayOf(new Date());
  return <Badge tone={late ? "bad" : "warn"}>{late ? "Πέρασε η προθεσμία" : `${status === "needs-fix" ? "Διόρθωση μέχρι" : "Μέχρι"} ${longDay(dueAt)}`}</Badge>;
}
