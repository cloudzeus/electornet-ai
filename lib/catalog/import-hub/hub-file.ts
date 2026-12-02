/** Από το Κέντρο εισαγωγής: ο οδηγός ανοίγει με `?job=…` και παίρνει πίσω το ίδιο αρχείο (χωρίς δεύτερο ανέβασμα). Client. */
export type HubHandoff = { job: string; noCreate: boolean; /** JSON `{icecat, eprel}` όπως το δέχονται τα routes */ enrich?: string };

/** Οι παράμετροι της σελίδας → handoff, ή null όταν η σελίδα άνοιξε κανονικά. */
export function hubFromParams(sp: Record<string, string | string[] | undefined>): HubHandoff | null {
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : sp[k]) as string | undefined;
  const job = one("job");
  if (!job || !/^[a-z0-9]{10,40}$/i.test(job)) return null;
  const enrich = one("enrich");
  return { job, noCreate: one("intent") === "fill", ...(enrich ? { enrich } : {}) };
}

export async function fetchHubFile(job: string): Promise<File> {
  const r = await fetch(`/api/admin/catalog/import-hub/file?job=${encodeURIComponent(job)}`);
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? "Το αρχείο του Κέντρου εισαγωγής δεν βρέθηκε.");
  const name = /filename\*=UTF-8''([^;]+)/.exec(r.headers.get("content-disposition") ?? "")?.[1];
  return new File([await r.blob()], name ? decodeURIComponent(name) : "arxeio.xlsx", { type: r.headers.get("content-type") ?? "" });
}
