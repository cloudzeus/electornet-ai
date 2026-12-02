"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { fetchHubFile } from "@/lib/catalog/import-hub/hub-file";

/** Οδηγός που άνοιξε από το Κέντρο εισαγωγής: φέρνει το αρχείο (ImportJob «upload») μία φορά και το δίνει στο `onFile`. */
export function HubFileLoader({ job, onFile, onError }: { job: string; onFile: (f: File) => void; onError: (message: string) => void }) {
  const [loading, setLoading] = useState(true);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    fetchHubFile(job).then(onFile, (e: Error) => onError(e.message)).finally(() => setLoading(false));
  }, [job, onFile, onError]);
  return loading ? (
    <p role="status" className="m-0 flex gap-2 items-center rounded-xl bg-eu-chip px-3 py-2 text-eu-navy text-[length:var(--fs-14)]">
      <Loader2 className="size-4 animate-spin motion-reduce:animate-none shrink-0" aria-hidden />Φέρνω το αρχείο από το Κέντρο εισαγωγής…
    </p>
  ) : null;
}
