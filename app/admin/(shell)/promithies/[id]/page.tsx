import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Download, ExternalLink, Lock, Phone } from "lucide-react";
import { Note, Plan, Reply, StaffUpload, TurnActions } from "@/components/admin/promithies/CardActions";
import { Contacts } from "@/components/admin/promithies/Contacts";
import { Photos } from "@/components/admin/promithies/Photos";
import { OpenInHub, Tests } from "@/components/admin/promithies/Tests";
import { box, day, h3, Head, KIND_ICON, ModeBanner, Needs, small, StatusBadge, when } from "@/components/admin/promithies/ui";
import { btn, focusRing, Meter } from "@/components/synergaton/ui";
import { can } from "@/lib/rbac/permissions";
import { requirePermission } from "@/lib/rbac/guard";
import { loadCard, whyOf, type Card, type Why } from "@/lib/suppliers/board";
import { addDays, addWorkingDays, dayOf, hasPrices, KIND_LABEL, mb, photosText, products, turnOf, type NeedKind } from "@/lib/suppliers/core";
import { mailMode } from "@/lib/suppliers/mail";
import { goneItems } from "@/lib/suppliers/items";
import { staffPhotos } from "@/lib/suppliers/photos";
import { staffTrials, stuckRequests } from "@/lib/suppliers/trials";

export const metadata = { title: "Αίτημα προμηθευτή" };
export const dynamic = "force-dynamic";

/** Η καρτέλα ενός αιτήματος: ποιος έχει σειρά, αρχεία, συνομιλία, επαφές, τι λείπει σήμερα, τι έγινε ως τώρα. */
export default async function SupplierRequestPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePermission("suppliers.read");
  const { id } = await params;
  const canWrite = can(user.permissions, "suppliers.write"), canPrices = can(user.permissions, "suppliers.prices"), canImport = can(user.permissions, "catalog.products.write");
  const [r, mode, tests, stuckNow] = await Promise.all([loadCard(id), mailMode(), staffTrials(id, canPrices), stuckRequests([id])]);
  if (!r) notFound();
  const [photos, h, gone] = await Promise.all([staffPhotos(id, r.supplier.s1Trdr), headers(), goneItems(id)]);
  const today = dayOf(new Date()), dueDay = dayOf(r.dueAt), turn = turnOf(r.status), open = turn !== "none";
  const wrote = open && !!r.messages.at(-1)?.fromSupplier;
  const stuck = turn === "supplier" && stuckNow.has(id), why = whyOf({ status: r.status, wrote, call: r.call, uploaded: r.uploaded, stuck });
  const canRemind = turn === "supplier" && !(r.lastReminderAt && new Date().getTime() - r.lastReminderAt.getTime() < 46 * 3600_000);
  const testsBox = tests.length > 0 && <Tests id={r.id} tests={tests} stuck={stuck} canWrite={canWrite} canImport={canImport} canPrices={canPrices} open={open} />; // όσο δουλεύει εκείνος πάνω πάνω, μόλις υποβάλει προηγούνται τα αρχεία
  const t = turnText(r, why, dueDay < today);
  return (
    <div className="eu-dense grid min-w-0 content-start gap-4">
      <Link href="/admin/promithies" className={`inline-flex min-h-11 items-center gap-1 self-start font-bold text-eu-blue text-[length:var(--fs-14)] ${focusRing}`}><ChevronLeft className="size-4" aria-hidden />Ποιος έστειλε</Link>
      <Head title={r.supplier.name} sub={<><span className="font-mono">{r.number}</span>{r.gaps ? `, ${products(r.gaps.products)} στο eshop` : ""}{r.owner ? `. Το έστειλε: ${r.owner}` : ""}</>} action={<StatusBadge status={r.status} why={why} />} />
      <ModeBanner mode={mode} canSettings={can(user.permissions, "settings.read")} />

      <section data-help="suppliers.turn" className={`grid gap-3 rounded-2xl border-2 p-4 ${t.us ? "border-[#f1dcb0] bg-[#fdf3e1]" : "border-eu-line bg-white"}`}>
        <div><h3 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-20)]">{t.title}</h3><p className="m-0 mt-1 max-w-[80ch] text-eu-ink-2 text-[length:var(--fs-15)]">{t.text}</p></div>
        {why === "call" && r.supplier.phone && <div><a href={`tel:${r.supplier.phone.replace(/[^\d+]/g, "")}`} className={btn("primary")}><Phone className="size-4" aria-hidden />{r.supplier.phone}</a></div>}
        {canWrite && <TurnActions id={r.id} status={r.status} turn={turn} canRemind={canRemind} minDay={addDays(today, 1)} startDay={addWorkingDays(today, 3)} nonce={h.get("x-nonce") ?? undefined} />}
      </section>

      <div className="grid items-start gap-4 @5xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="grid gap-4">
          {turn === "supplier" && testsBox}
          <section data-help="suppliers.files" className={box}>
            <h3 className={h3}>Αρχεία</h3>
            <ul className="m-0 grid list-none gap-2 p-0">
              {r.files.map((f) => {
                const Icon = KIND_ICON[f.kind as NeedKind] ?? KIND_ICON.content, locked = hasPrices(f.kind) && !canPrices;
                return (
                  <li key={f.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-eu-line p-3">
                    <Icon className="size-5 text-eu-blue" aria-hidden />
                    <div className="min-w-0 flex-[1_1_14rem]"><p className="m-0 break-words font-bold text-eu-ink text-[length:var(--fs-15)]">{f.name}</p><p className={`m-0 ${small}`}>{[KIND_LABEL[f.kind as NeedKind], f.rows ? `${products(f.rows)}, ελεγμένα` : f.size ? mb(f.size) : null, `${f.byName}${f.staffId ? " (από εμάς)" : ""}`, when(f.createdAt)].filter(Boolean).join(" · ")}</p></div>
                    {f.url ? (locked ? <Locked /> : <a href={f.url} target="_blank" rel="noopener noreferrer nofollow" className={btn("secondary", "sm")}><ExternalLink className="size-4" aria-hidden />Άνοιξε</a>) : locked ? <Locked /> : <a href={`/api/admin/suppliers/files/${f.id}`} className={btn("secondary", "sm")}><Download className="size-4" aria-hidden />Κατέβασε</a>}
                    {canImport && !locked && !f.url && /\.(xlsx|csv)$/i.test(f.name) && <OpenInHub id={r.id} fileId={f.id} />}
                  </li>
                );
              })}
              {!r.files.length && <li className="text-eu-muted text-[length:var(--fs-15)]">Δεν ήρθε ακόμη αρχείο.</li>}
            </ul>
            {r.files.length > 0 && <p className={`m-0 ${small}`}>Τα Excel και τα CSV ανοίγουν κατευθείαν στον οδηγό εισαγωγής. Τα υπόλοιπα κατέβασέ τα και πήγαινε στο <Link href="/admin/catalog/templates/kentro" className="font-bold text-eu-blue underline">Κέντρο εισαγωγής</Link>.</p>}
            {canWrite && open && <StaffUpload id={r.id} />}
          </section>

          <Photos id={r.id} data={photos} canWrite={canWrite} canUse={canImport} />
          {gone.length > 0 && (
            <section data-help="suppliers.gone" className={box}>
              <h3 className={h3}>Δεν βγαίνουν πια</h3>
              <p className={`m-0 ${small}`}>Ο προμηθευτής τα σήμανε από τη σελίδα του. Ο κατάλογός μας δεν άλλαξε — αποφασίζουμε εμείς αν θα κατέβουν.</p>
              <ul className="m-0 grid list-none gap-2 p-0">
                {gone.map((g) => <li key={g.code} className="flex flex-wrap items-baseline gap-2 rounded-xl border border-eu-line p-3"><b className="font-bold text-eu-ink text-[length:var(--fs-14)]">{g.title}</b><span className="text-eu-muted text-[length:var(--fs-12)]">Κωδ. {g.code}</span></li>)}
              </ul>
            </section>
          )}
          {turn !== "supplier" && testsBox}
          <section data-help="suppliers.talk" className={box}>
            <h3 className={h3}>Συνομιλία</h3>
            <ol className="m-0 grid list-none gap-3 p-0">
              {r.message && <Bubble who={r.owner ?? "Euronics"} at={r.createdAt} text={r.message} note="μαζί με το αίτημα" />}
              {r.messages.map((m) => <Bubble key={m.id} who={m.authorName} at={m.createdAt} text={m.text} theirs={m.fromSupplier} />)}
              {!r.message && !r.messages.length && <li className="text-eu-muted text-[length:var(--fs-15)]">Κανένα μήνυμα ακόμη.</li>}
            </ol>
            {canWrite && !["draft", "cancelled"].includes(r.status) && <Reply id={r.id} />}
          </section>
        </div>

        <div className="grid gap-4">
          <section data-help="suppliers.plan" className={box}>
            <h3 className={h3}>Τι ζητήσαμε</h3>
            <Needs needs={r.needs} />
            {canWrite && open ? <Plan key={`${dueDay}${r.remindersOn}`} id={r.id} dueDay={dueDay} minDay={addDays(today, 1)} remindersOn={r.remindersOn} /> : <p className={`m-0 ${small}`}>Προθεσμία: {day(r.dueAt)}</p>}
            {r.next && <p className={`m-0 ${small}`}>{mode.reminders ? <>Επόμενη αυτόματη υπενθύμιση: <b className="text-eu-ink">{day(new Date(`${r.next}T12:00:00Z`))}</b>, 09:30</> : "Οι αυτόματες υπενθυμίσεις είναι κλειστές στις Ρυθμίσεις αποστολής."}</p>}
          </section>
          {r.gaps && <TodayGaps g={r.gaps} />}
          <section data-help="suppliers.contacts" className={box}><h3 className={h3}>Σε ποιους γράφουμε</h3><Contacts supplierId={r.supplier.id} contacts={r.supplier.contacts} canWrite={canWrite} /></section>
          <section data-help="suppliers.history" className={box}>
            <h3 className={h3}>Τι έγινε ως τώρα</h3>
            {canWrite && <Note id={r.id} />}
            <ol className="m-0 grid list-none gap-2 p-0 text-[length:var(--fs-14)]">{r.history.map((h) => <li key={h.id} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3"><span className="text-eu-muted tabular-nums">{when(h.createdAt)}</span><span className="min-w-0 break-words text-eu-ink-2">{historyText(h.action, (h.after ?? {}) as Record<string, unknown>)}</span></li>)}</ol>
          </section>
        </div>
      </div>
    </div>
  );
}

const Locked = () => <span className="inline-flex items-center gap-1.5 text-eu-muted text-[length:var(--fs-14)]" title="Έχει χονδρικές τιμές. Χρειάζεται το δικαίωμα «χονδρικές τιμές»."><Lock className="size-4" aria-hidden />Κλειδωμένο</span>;

function Bubble({ who, at, text, theirs, note }: { who: string; at: Date; text: string; theirs?: boolean; note?: string }) {
  return <li className={`max-w-[85%] rounded-2xl p-3 ${theirs ? "bg-eu-surface-2" : "justify-self-end bg-eu-chip"}`}><p className="m-0 font-bold text-eu-ink text-[length:var(--fs-14)]">{who} <span className="font-normal text-eu-ink-3">{when(at)}{note ? `, ${note}` : ""}</span></p><p className="m-0 mt-1 whitespace-pre-wrap break-words text-eu-ink text-[length:var(--fs-15)]">{text}</p></li>;
}

function TodayGaps({ g }: { g: NonNullable<Card["gaps"]> }) {
  const rows = ([["Λιγότερες από 3 φωτογραφίες", g.fewPhotos], ["Φωτογραφίες κάτω από 800 pixel", g.smallPhotos], ["Μικρή ή καθόλου περιγραφή", g.weakText], ["Λιγότερα από 5 χαρακτηριστικά", g.fewSpecs]] as const);
  return (
    <section data-help="suppliers.gaps" className={box}>
      <div><h3 className={h3}>Τι λείπει σήμερα</h3><p className={`m-0 ${small}`}>Από τα {products(g.products)} του στο eshop. Οι αριθμοί πέφτουν όσο μπαίνουν τα αρχεία του.</p></div>
      <dl className="m-0 grid gap-2.5">{rows.map(([label, n]) => <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1 text-[length:var(--fs-14)]"><dt className="text-eu-ink-2">{label}</dt><dd className="m-0 font-bold text-eu-ink tabular-nums">{n ? `${n} από ${g.products}` : <span className="text-eu-green">κανένα</span>}</dd><div className="col-span-2"><Meter size="sm" value={n} max={g.products} tone="blue" label={`${label}: ${n} από ${g.products}`} /></div></div>)}</dl>
    </section>
  );
}

function turnText(r: Card, why: Why, late: boolean): { us: boolean; title: string; text: string } {
  const reminded = r.lastReminderAt ? ` Τελευταία υπενθύμιση: ${day(r.lastReminderAt)}.` : "";
  if (r.status === "done") return { us: false, title: "Ολοκληρώθηκε", text: `Έκλεισε ${r.closedAt ? when(r.closedAt) : ""}. Αν βρεις κάτι λάθος, ζήτα διόρθωση και ανοίγει ξανά.` };
  if (r.status === "cancelled") return { us: false, title: "Ακυρώθηκε", text: "Ο προμηθευτής δεν το βλέπει. Για νέα προσπάθεια φτιάξε καινούργιο αίτημα." };
  if (why === "draft") return { us: true, title: "Δεν στάλθηκε ακόμη", text: r.supplier.contacts.some((c) => c.active) ? "Το email δεν έφυγε. Δες στο ιστορικό τον λόγο και στείλε ξανά." : "Λείπει email. Πρόσθεσε επαφή δεξιά και μετά στείλε." };
  if (why === "submitted") return { us: true, title: "Σειρά μας: έλεγξε όσα έστειλε", text: "Δες τα αρχεία. Αν είναι εντάξει κλείσε το αίτημα, αλλιώς γράψε τι θέλει διόρθωση και ξαναπερνά στον προμηθευτή." };
  if (why === "wrote") return { us: true, title: "Σειρά μας: σου έγραψε", text: "Απάντησέ του στη συνομιλία. Μέχρι τότε δεν πιέζουμε για αρχείο." };
  if (why === "call") return { us: true, title: "Πάρ’ τους τηλέφωνο", text: `Πήραν όλες τις υπενθυμίσεις και δεν απάντησαν. Ίσως το email πάει σε λάθος άνθρωπο.${reminded}` };
  if (why === "stuck") return { us: true, title: "Κόλλησε, βοήθησέ τον", text: `Δοκίμασε το αρχείο του τρεις φορές χωρίς να βελτιωθεί. Πρότεινε τις διορθώσεις από κάτω${r.supplier.phone ? `, ή πάρε στο ${r.supplier.phone}` : ""}.` };
  if (why === "unsent-files") return { us: false, title: "Ετοιμάζει το αρχείο του, δεν υπέβαλε ακόμη", text: "Βλέπεις από κάτω πού βρίσκεται. Όσο το δουλεύει, οι αυτόματες υπενθυμίσεις σταματούν." };
  return { us: false, title: "Σειρά του προμηθευτή", text: `${r.status === "needs-fix" ? "Του ζητήσαμε διόρθωση." : r.status === "opened" ? `Μπήκε στη σελίδα του${r.openedAt ? ` ${when(r.openedAt)}` : ""}.` : "Πήρε το email, δεν έχει μπει ακόμη στη σελίδα του."}${late ? " Η προθεσμία πέρασε." : ""}${reminded}` };
}

function historyText(action: string, a: Record<string, unknown>): string {
  const s = (k: string) => (typeof a[k] === "string" ? (a[k] as string) : "");
  const by = s("by") || "Euronics";
  switch (action.replace("suppliers.", "")) {
    case "sent": return `${by}: έστειλε το αίτημα`;
    case "send-failed": return `Δεν στάλθηκε: ${s("error")}`;
    case "auto-reminder": return "Αυτόματη υπενθύμιση";
    case "reminder": return `${by}: υπενθύμιση${s("text") ? ` «${s("text")}»` : ""}`;
    case "fix": return `${by}: ζήτησε διόρθωση`;
    case "done": return `${by}: το έκλεισε ως ολοκληρωμένο`;
    case "cancelled": return `${by}: το ακύρωσε`;
    case "plan": return `${by}: ${s("dueDay") ? `νέα προθεσμία ${day(new Date(`${s("dueDay")}T12:00:00Z`))}` : a.remindersOn ? "άνοιξε τις υπενθυμίσεις" : "σταμάτησε τις υπενθυμίσεις"}`;
    case "note": return `Σημείωση, ${by}: ${s("text")}`;
    case "opened": return `${by}: μπήκε στη σελίδα του`;
    case "file": return `${by}: πρόσθεσε «${s("file")}»`;
    case "file-removed": return `${by}: αφαίρεσε «${s("file")}»`;
    case "download": return `${by}: κατέβασε «${s("file")}»`;
    case "submitted": return `${by}: ${s("title") ? s("title").replace(/^Υ/, "υ") : "υπέβαλε"}`;
    case "updated": return `${by}: ενημέρωσε τον προμηθευτή για ${products(Number(a.products) || 0)}${a.due ? ` και ζήτησε τα υπόλοιπα` : " και το έκλεισε"}`;
    case "photos-used": return `${by}: έβαλε ${photosText(Number(a.files) || 0)} στο «${s("product")}»`;
    case "photos-rejected": return `${by}: δεν δέχτηκε ${photosText(Number(a.files) || 0)}. ${s("why")}`;
    case "test": return `${by}: δοκίμασε «${s("file")}»${a.total ? `, ${a.ready} από ${a.total} έτοιμα` : ", δεν βρέθηκαν προϊόντα"}`;
    case "proposal": return `${by}: πρότεινε διόρθωση στο ${s("cell")}`;
    case "import": return `${by}: άνοιξε «${s("file")}» στον οδηγό εισαγωγής`;
    case "contact-suggested": return `${by}: πρότεινε επαφή, ${s("contact")}`;
    default: return action;
  }
}
