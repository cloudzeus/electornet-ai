"use client";
import { useEffect, useRef } from "react";
import { take, HUB_GONE } from "@/lib/catalog/import-hub/hub-file";

/** Οδηγός που άνοιξε από το Κέντρο εισαγωγής: παίρνει μία φορά το αρχείο από τη μνήμη του browser και το δίνει στο `onFile`. */
export function HubFileLoader({ token, onFile, onError }: { token: string; onFile: (f: File) => void; onError: (message: string) => void }) {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const f = take(token);
    if (f) onFile(f); else onError(HUB_GONE);
  }, [token, onFile, onError]);
  return null;
}
