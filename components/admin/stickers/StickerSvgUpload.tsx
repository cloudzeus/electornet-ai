"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import { createStickerFromImage, createStickerFromSvg } from "@/app/admin/(shell)/stickers/actions";

/** Ανέβασμα δικού σου sticker — SVG ή εικόνα με διαφάνεια (PNG / WebP). Το SVG Καθαρίζεται (χωρίς scripts / εξωτερικούς συνδέσμους) και ανοίγει στον σχεδιαστή. */
export function StickerSvgUpload({ onCreated }: { /** μέσα σε επιλογή sticker: μένεις στη σελίδα και το νέο sticker επιλέγεται */ onCreated?: (id: string) => void } = {}) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const pick = (file: File) => {
    setErr(null);
    const svg = /\.svg$/i.test(file.name);
    if (!svg && !/\.(png|webp)$/i.test(file.name)) return setErr("Δεκτά αρχεία SVG, PNG ή WebP.");
    if (svg && file.size > 300 * 1024) return setErr("Το SVG είναι μεγαλύτερο από 300 KB.");
    if (!svg && file.size > 2 * 1024 * 1024) return setErr("Η εικόνα είναι μεγαλύτερη από 2 MB.");
    start(async () => {
      const r = svg ? await createStickerFromSvg(file.name, await file.text()) : await (async () => {
        // PNG / WebP: πρώτα στη βιβλιοθήκη media (όπως είναι, με τη διαφάνειά του), μετά γίνεται sticker
        const bmp = await createImageBitmap(file).catch(() => null);
        if (!bmp) return { ok: false as const, error: "Το αρχείο δεν διαβάζεται ως εικόνα." };
        const fd = new FormData(); fd.append("file", file); fd.append("keepFormat", "1");
        const up = await fetch("/api/admin/media/upload", { method: "POST", body: fd }).then((x) => x.json()).catch(() => null);
        if (!up?.url) return { ok: false as const, error: up?.error ?? "Το ανέβασμα δεν έγινε. Δοκίμασε ξανά." };
        return createStickerFromImage(file.name, up.url, bmp.width, bmp.height);
      })(); if (!r.ok) setErr(r.error); else if (onCreated) onCreated(r.id); else router.push(`/admin/stickers/${r.id}`);
    });
  };
  return (
    <div className="grid gap-1">
      <button type="button" disabled={pending} onClick={() => ref.current?.click()} className="inline-flex items-center gap-2 rounded-full border-2 border-eu-navy text-eu-navy font-extrabold text-[length:var(--fs-15)] px-5 min-h-11 hover:bg-eu-chip disabled:opacity-50">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Upload className="size-4" aria-hidden />} Ανέβασμα SVG ή PNG
      </button>
      <input ref={ref} type="file" accept=".svg,.png,.webp,image/svg+xml,image/png,image/webp" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ""; }} />
      {err && <p role="alert" className="m-0 text-eu-red text-[length:var(--fs-13)]">{err}</p>}
    </div>
  );
}
