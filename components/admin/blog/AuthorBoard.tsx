"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ExternalLink, Loader2, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import type { AdminAuthor } from "@/lib/blog/store";
import { deleteAuthorAction, saveAuthorAction } from "@/app/admin/(shell)/blog/actions";
import { Area, MediaUrl, Txt } from "@/components/admin/cms/brand/fields";
import { ResultBanner, StatusPill, ToggleField } from "@/components/admin/settings/ui";
import { Dialog } from "@/components/admin/catalog/QuickActions";

export function Avatar({ src, name, className = "size-12" }: { src: string | null; name: string; className?: string }) {
  return src
    // eslint-disable-next-line @next/next/no-img-element -- μικρογραφία συγγραφέα
    ? <img src={src} alt="" className={`${className} shrink-0 rounded-full object-cover bg-eu-surface`} />
    : <span aria-hidden className={`${className} shrink-0 rounded-full bg-eu-chip text-eu-navy grid place-items-center font-heading font-extrabold`}>{name.trim().slice(0, 1).toLocaleUpperCase("el") || <UserRound className="size-5" />}</span>;
}

export function AuthorBoard({ authors }: { authors: AdminAuthor[] }) {
  const router = useRouter();
  const [edit, setEdit] = useState<AdminAuthor | "new" | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) => start(async () => {
    const r = await fn();
    setMsg({ ok: r.ok, text: r.message });
    if (r.ok) { setEdit(null); router.refresh(); }
  });

  return (
    <div className="grid gap-3 min-w-0">
      {msg && <ResultBanner ok={msg.ok}>{msg.text}</ResultBanner>}
      <div className="flex items-center justify-between gap-3">
        <p className="m-0 text-eu-ink-3 text-[length:var(--fs-13)] max-w-[70ch]">Ο συγγραφέας φαίνεται κάτω από τον τίτλο κάθε άρθρου, με φωτογραφία και ιδιότητα, και έχει σελίδα με όλα τα άρθρα του.</p>
        <button type="button" onClick={() => { setEdit("new"); setMsg(null); }} className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-14)] px-4 min-h-10 hover:bg-eu-blue"><Plus className="size-4" aria-hidden />Νέος συγγραφέας</button>
      </div>
      {!authors.length ? (
        <div className="rounded-xl border border-dashed border-eu-line bg-white px-4 py-10 grid justify-items-center gap-2 text-center">
          <UserRound className="size-7 text-eu-blue" aria-hidden />
          <b className="text-eu-ink text-[length:var(--fs-15)]">Δεν υπάρχουν συγγραφείς ακόμη</b>
          <span className="text-eu-ink-3 text-[length:var(--fs-13)] max-w-[46ch]">Πρόσθεσε όσους γράφουν στο blog. Ένα άρθρο με όνομα και πρόσωπο διαβάζεται με περισσότερη εμπιστοσύνη.</span>
        </div>
      ) : (
        <ul data-help="blog.authors.list" className="m-0 p-0 list-none grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] gap-3">
          {authors.map((a) => (
            <li key={a.id} className={`rounded-xl border border-eu-line bg-white p-4 grid gap-3 content-start ${a.active ? "" : "opacity-75"}`}>
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={a.photo} name={a.name} className="size-14 text-[length:var(--fs-20)]" />
                <div className="grid min-w-0">
                  <b className="font-heading text-eu-ink text-[length:var(--fs-16)] truncate">{a.name}</b>
                  <span className="text-eu-ink-3 text-[length:var(--fs-13)] truncate">{a.role || "Χωρίς ιδιότητα"}</span>
                </div>
              </div>
              <p className={`m-0 text-[length:var(--fs-13)] leading-snug line-clamp-3 min-h-[3.9em] ${a.bio ? "text-eu-ink-2" : "text-eu-muted"}`}>{a.bio || "Δεν έχει βιογραφικό. Δύο προτάσεις αρκούν: τι ξέρει καλά και γιατί να τον εμπιστευτεί ο αναγνώστης."}</p>
              <div className="flex items-center justify-between gap-2 border-t border-eu-line-2 pt-3">
                <span className="flex items-center gap-2">
                  <StatusPill status={a.active ? "live" : "off"} text={a.active ? "Ενεργός" : "Ανενεργός"} />
                  <span className="text-eu-ink-3 text-[length:var(--fs-13)] tabular-nums">{a._count.posts} {a._count.posts === 1 ? "άρθρο" : "άρθρα"}</span>
                </span>
                <span className="flex items-center gap-1">
                  {a._count.posts > 0 && <a href={`/blog/syggrafeas/${a.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`${a.name} στο site`} title="Στο site" className="size-9 grid place-items-center rounded-full text-eu-ink-3 hover:bg-eu-surface hover:text-eu-navy"><ExternalLink className="size-4" aria-hidden /></a>}
                  <button type="button" onClick={() => { setEdit(a); setMsg(null); }} className="inline-flex items-center gap-1.5 rounded-full border border-eu-line bg-white text-eu-navy font-bold text-[length:var(--fs-13)] px-3 min-h-9 hover:border-eu-navy"><Pencil className="size-3.5" aria-hidden />Αλλαγή</button>
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit === "new" ? "Νέος συγγραφέας" : "Στοιχεία συγγραφέα"} icon={<UserRound className="size-4 text-eu-blue" aria-hidden />}>
        {edit && <AuthorForm key={edit === "new" ? "new" : edit.id} author={edit === "new" ? null : edit} busy={busy} onSave={(v) => run(() => saveAuthorAction(v))} onDelete={(id) => run(() => deleteAuthorAction(id))} />}
      </Dialog>
    </div>
  );
}

function AuthorForm({ author, busy, onSave, onDelete }: { author: AdminAuthor | null; busy: boolean; onSave: (v: { id?: string; name: string; role: string; bio: string; photo: string; active: boolean }) => void; onDelete: (id: string) => void }) {
  const [name, setName] = useState(author?.name ?? "");
  const [role, setRole] = useState(author?.role ?? "");
  const [bio, setBio] = useState(author?.bio ?? "");
  const [photo, setPhoto] = useState(author?.photo ?? "");
  const [active, setActive] = useState(author?.active ?? true);
  return (
    <form className="@container grid gap-3" onSubmit={(e) => { e.preventDefault(); onSave({ id: author?.id, name, role, bio, photo, active }); }}>
      <Txt label="Όνομα" value={name} onChange={setName} max={50} placeholder="π.χ. Μαρία Παπαδοπούλου" />
      <Txt label="Ιδιότητα" value={role} onChange={setRole} max={50} placeholder="π.χ. Σύμβουλος κλιματισμού" help="Φαίνεται κάτω από το όνομα. Τι ξέρει καλά, όχι ο τίτλος της θέσης." />
      <Area label="Σύντομο βιογραφικό" value={bio} onChange={setBio} max={300} rows={3} help="Δύο προτάσεις στο τέλος κάθε άρθρου του." />
      <MediaUrl label="Φωτογραφία" value={photo} onChange={setPhoto} help="Τετράγωνη, με το πρόσωπο στο κέντρο. Κόβεται σε κύκλο." />
      <ToggleField name="active" label="Ενεργός" help={active ? "Εμφανίζεται στην επιλογή συγγραφέα των άρθρων." : "Δεν προτείνεται σε νέα άρθρα. Τα άρθρα που έχει γράψει μένουν με το όνομά του."} checked={active} onChange={setActive} />
      <div className="flex items-center justify-between gap-2 pt-1">
        <button type="submit" disabled={busy || !name.trim()} className="inline-flex items-center gap-1.5 rounded-full bg-eu-navy text-white font-bold text-[length:var(--fs-14)] px-5 min-h-11 hover:bg-eu-blue disabled:opacity-50">{busy && <Loader2 className="size-4 animate-spin" aria-hidden />}{author ? "Αποθήκευση" : "Δημιουργία"}</button>
        {author && (author._count.posts === 0
          ? <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Να διαγραφεί ο συγγραφέας «${author.name}»; Δεν αναιρείται.`)) onDelete(author.id); }} className="inline-flex items-center gap-1.5 rounded-full px-3 min-h-9 font-bold text-eu-red text-[length:var(--fs-13)] hover:bg-eu-red/10"><Trash2 className="size-4" aria-hidden />Διαγραφή</button>
          : <span className="text-eu-ink-3 text-[length:var(--fs-13)] text-right max-w-[22ch]">Έχει άρθρα: γίνεται ανενεργός, δεν διαγράφεται.</span>)}
      </div>
    </form>
  );
}
