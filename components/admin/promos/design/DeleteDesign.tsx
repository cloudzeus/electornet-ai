"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { deleteDesignAction } from "@/app/admin/(shell)/prosfores/banner-design/actions";

/** Διαγραφή σχεδίου από την κάρτα του στη λίστα, χωρίς να ανοίξεις το σχέδιο. Τα banners που το ακολουθούν δεν αλλάζουν εμφάνιση. */
export function DeleteDesign({ designKey, name, used }: { designKey: string; name: string; used: number }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  return (
    <button type="button" data-help="bd.card-delete" disabled={busy} aria-label={`Διαγραφή του σχεδίου ${name}`}
      onClick={() => { if (window.confirm(`Διαγραφή του σχεδίου «${name}»;${used ? ` Τα ${used} banners που το ακολουθούν μένουν όπως είναι, απλώς δεν θα ακολουθούν πια σχέδιο.` : ""}`)) start(async () => { await deleteDesignAction(designKey); router.refresh(); }); }}
      className="relative z-10 inline-flex items-center gap-1 rounded-full px-2.5 min-h-9 font-bold text-eu-red text-[length:var(--fs-13)] hover:bg-eu-red/10 cursor-pointer disabled:opacity-50">
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Trash2 className="size-4" aria-hidden />}Διαγραφή
    </button>
  );
}
