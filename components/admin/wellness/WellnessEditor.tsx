"use client";

import { useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Eye, EyeOff, Loader2, Save, Send, Undo2 } from "lucide-react";
import { ProductList } from "@/components/admin/cms/brand/ProductPicker";
import { SiteLinkInput } from "@/components/admin/SiteLinkInput";
import { SectionOrder } from "./SectionOrder";
import { ImageUrlField } from "@/components/admin/promos/ImageUrlField";
import type { PickProduct } from "@/app/admin/(shell)/cms/brand-stores/actions";
import type { WellnessDoc } from "@/lib/wellness/model";
import { publishWellnessAction, saveWellnessAction, unpublishWellnessAction } from "@/app/admin/(shell)/wellness/actions";

type Issue = { key: string; title: string; live: boolean };
type BlogCat = { slug: string; name: string };

function Section({ title, help, children, "data-help": dataHelp }: { title: string; help?: string; children: ReactNode; "data-help": string }) {
  return (
    <section data-help={dataHelp} className="grid gap-3 rounded-2xl bg-white border border-eu-line p-4 content-start">
      <div>
        <h2 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-17)]">{title}</h2>
        {help && <p className="m-0 mt-0.5 text-eu-muted text-[length:var(--fs-13)]">{help}</p>}
      </div>
      {children}
    </section>
  );
}

const input = "w-full rounded-xl border-2 border-eu-line px-3 min-h-11 text-[length:var(--fs-15)] bg-white";
const lbl = "grid gap-1 text-[length:var(--fs-14)] font-bold text-eu-ink-2";

/** Διαχείριση Euronics Wellness: ένα έγγραφο με πρόχειρο/δημοσίευση, όπως οι Ψηφιακοί κατάλογοι. */
export function WellnessEditor({ initial, info: initialInfo, issues, blogCats, status, canPublish }: {
  initial: WellnessDoc;
  info: Record<string, PickProduct>;
  issues: Issue[];
  blogCats: BlogCat[];
  status: { published: boolean; publishedAt: string | null; changed: boolean };
  canPublish: boolean;
}) {
  const [doc, setDoc] = useState<WellnessDoc>(initial);
  const [info, setInfo] = useState(initialInfo);
  const [msg, setMsg] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, start] = useTransition();
  const up = (patch: Partial<WellnessDoc>) => { setDoc((d) => ({ ...d, ...patch })); setDirty(true); setMsg(null); };
  const addInfo = (ps: PickProduct[]) => setInfo((x) => ({ ...x, ...Object.fromEntries(ps.map((p) => [p.id, p])) }));
  const run = (fn: () => Promise<{ message?: string } | { at?: string }>, done: string) => start(async () => {
    try { const r = await fn(); setDirty(false); setMsg("message" in r && r.message ? r.message : done); }
    catch { setMsg("Κάτι πήγε στραβά — δοκίμασε ξανά."); }
  });

  const listProps = { brandId: null as string | null, brandName: "Euronics", info, onInfo: addInfo };

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center gap-3 justify-between">
        <div>
          <h1 className="m-0 font-heading font-bold text-eu-ink text-[length:var(--fs-24)]">Euronics Wellness</h1>
          <p className="m-0 mt-0.5 text-eu-muted text-[length:var(--fs-14)]">
            Η ενότητα /wellness: hero, θεματικές, βιτρίνα με προϊόντα και άρθρα, υπολογιστές, περιοδικό.{" "}
            <Link href="/wellness" target="_blank" className="inline-flex items-center gap-1 font-bold text-eu-blue hover:underline">Δες τη σελίδα <ExternalLink className="size-3.5" aria-hidden /></Link>
          </p>
        </div>
        <div data-help="katastasi" className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-bold text-[length:var(--fs-13)] ${status.published ? "bg-eu-green/10 text-eu-green" : "bg-eu-amber/15 text-eu-ink-2"}`}>
            {status.published ? <><CheckCircle2 className="size-4" aria-hidden /> Δημοσιευμένη{status.changed || dirty ? " · με αλλαγές στο πρόχειρο" : ""}</> : "Μόνο πρόχειρο — δεν φαίνεται δημόσια"}
          </span>
          <button type="button" disabled={busy} onClick={() => run(() => saveWellnessAction(doc), "Το πρόχειρο αποθηκεύτηκε.")}
            className="inline-flex items-center gap-2 rounded-full border-2 border-eu-navy text-eu-navy px-4 min-h-11 font-bold text-[length:var(--fs-14)] hover:bg-eu-navy hover:text-white disabled:opacity-50">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />} Αποθήκευση πρόχειρου
          </button>
          {canPublish && (
            <button type="button" disabled={busy} onClick={() => run(() => publishWellnessAction(doc), "Δημοσιεύτηκε.")}
              className="inline-flex items-center gap-2 rounded-full bg-eu-navy text-white px-4 min-h-11 font-extrabold text-[length:var(--fs-14)] hover:bg-eu-blue disabled:opacity-50">
              <Send className="size-4" aria-hidden /> Δημοσίευση
            </button>
          )}
          {canPublish && status.published && (
            <button type="button" disabled={busy} onClick={() => run(() => unpublishWellnessAction(), "Αποσύρθηκε.")}
              className="inline-flex items-center gap-2 rounded-full border-2 border-eu-line text-eu-red px-4 min-h-11 font-bold text-[length:var(--fs-14)] hover:border-eu-red disabled:opacity-50">
              <Undo2 className="size-4" aria-hidden /> Απόσυρση
            </button>
          )}
        </div>
      </header>
      {msg && <p role="status" className="m-0 rounded-xl bg-eu-chip px-4 py-2.5 font-bold text-eu-navy text-[length:var(--fs-14)]">{msg}</p>}

      <div className="grid @5xl:grid-cols-2 gap-4 items-start">
        <Section data-help="hero" title="Hero" help="Η μεγάλη εικόνα με τον τίτλο στην κορυφή του /wellness.">
          <label className="inline-flex items-center gap-2 font-bold text-eu-ink-2 text-[length:var(--fs-14)]">
            <input type="checkbox" checked={doc.visible} onChange={(e) => up({ visible: e.target.checked })} className="size-5 accent-eu-navy" />
            {doc.visible ? <Eye className="size-4" aria-hidden /> : <EyeOff className="size-4" aria-hidden />} Η ενότητα φαίνεται δημόσια (μετά από δημοσίευση)
          </label>
          <ImageUrlField label="Εικόνα hero" value={doc.hero.image} onChange={(v) => up({ hero: { ...doc.hero, image: v } })} help="Οριζόντια φωτογραφία· σκουραίνει αυτόματα αριστερά για να διαβάζεται ο τίτλος." />
          <label className={lbl}>Τίτλος<input className={input} value={doc.hero.title} onChange={(e) => up({ hero: { ...doc.hero, title: e.target.value } })} /></label>
          <label className={lbl}>Υπότιτλος<textarea rows={2} className={`${input} py-2`} value={doc.hero.sub} onChange={(e) => up({ hero: { ...doc.hero, sub: e.target.value } })} /></label>
        </Section>

        <Section data-help="periodiko" title="Περιοδικό Wellness" help="Τεύχος από τους Ψηφιακούς καταλόγους — φαίνεται με «Ξεφύλλισέ το» και PDF.">
          <label className={lbl}>Τεύχος
            <select className={input} value={doc.magazineKey ?? ""} onChange={(e) => up({ magazineKey: e.target.value || null })}>
              <option value="">— Χωρίς περιοδικό —</option>
              {issues.map((i) => <option key={i.key} value={i.key}>{i.title}{i.live ? "" : " (μη δημοσιευμένο — δεν θα φανεί)"}</option>)}
            </select>
          </label>
          <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Στη σελίδα φαίνεται μόνο αν το τεύχος είναι δημοσιευμένο στους <Link href="/admin/katalogoi" className="font-bold text-eu-blue hover:underline">Ψηφιακούς καταλόγους</Link>.</p>
        </Section>
      </div>

      <Section data-help="diataxi" title="Διάταξη σελίδας" help="Σύρε από τη λαβή (ή με τα βέλη) για να αλλάξεις τη σειρά των ενοτήτων στη σελίδα. Το hero μένει πάντα πρώτο· οι ζώνες banners ακολουθούν την ενότητά τους.">
        <SectionOrder order={doc.sections} onChange={(sections) => up({ sections })} />
      </Section>

      <Section data-help="thematikes" title="Θεματικές — «Τέσσερις δρόμοι»" help="Οι 4 κάρτες κάτω από το hero. Ο σύνδεσμος μπορεί να είναι κατηγορία (π.χ. /katigoria/…), σελίδα μάρκας ή άρθρο.">
        <div className="grid @3xl:grid-cols-2 gap-3">
          {doc.themes.map((t, i) => (
            <div key={i} className="grid gap-2 rounded-xl bg-eu-surface p-3">
              <div className="grid @xl:grid-cols-2 gap-2 items-start">
                <label className={lbl}>Τίτλος<input className={input} value={t.title} onChange={(e) => up({ themes: doc.themes.with(i, { ...t, title: e.target.value }) })} /></label>
                <SiteLinkInput label="Σύνδεσμος" inputClass={input} value={t.href} onChange={(v) => up({ themes: doc.themes.with(i, { ...t, href: v }) })} />
              </div>
              <label className={lbl}>Κείμενο<input className={input} value={t.text} onChange={(e) => up({ themes: doc.themes.with(i, { ...t, text: e.target.value }) })} /></label>
              <ImageUrlField label="Φωτογραφία" value={t.image} onChange={(v) => up({ themes: doc.themes.with(i, { ...t, image: v }) })} />
            </div>
          ))}
        </div>
      </Section>

      <Section data-help="vitrina" title="Βιτρίνα — «Προϊόντα και ιδέες, μαζί»" help="Τα προϊόντα μπαίνουν με τη σειρά τους· ανάμεσά τους μπαίνουν αυτόματα κάρτες από τα πιο πρόσφατα άρθρα των κατηγοριών Blog που θα τσεκάρεις (με chips των προϊόντων που αναφέρει κάθε άρθρο).">
        <div className="grid @3xl:grid-cols-2 gap-4 items-start">
          <ProductList {...listProps} label="Προϊόντα της βιτρίνας" ids={doc.showcaseIds} max={12} onChange={(ids) => up({ showcaseIds: ids })} />
          <div className="grid gap-2">
            <span className="font-bold text-eu-ink text-[length:var(--fs-14)]">Κατηγορίες Blog για τις κάρτες περιεχομένου</span>
            {blogCats.length === 0 && <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Δεν υπάρχουν ορατές κατηγορίες Blog.</p>}
            <div className="grid gap-1">
              {blogCats.map((c) => (
                <label key={c.slug} className="inline-flex items-center gap-2 rounded-lg px-2 min-h-10 font-semibold text-eu-ink-2 text-[length:var(--fs-14)] hover:bg-eu-surface">
                  <input type="checkbox" className="size-5 accent-eu-navy" checked={doc.blogCategories.includes(c.slug)}
                    onChange={(e) => up({ blogCategories: e.target.checked ? [...doc.blogCategories, c.slug] : doc.blogCategories.filter((s) => s !== c.slug) })} />
                  {c.name}
                </label>
              ))}
            </div>
          </div>
        </div>
      </Section>

      <Section data-help="ypologistes" title="Υπολογιστές" help="Το κείμενο της μπλε κάρτας στην αρχική και οι προτάσεις προϊόντων κάτω από κάθε υπολογιστή (έως 4 η καθεμία).">
        <div className="grid @3xl:grid-cols-2 gap-2">
          <label className={lbl}>Τίτλος κάρτας<input className={input} value={doc.calc.title} onChange={(e) => up({ calc: { ...doc.calc, title: e.target.value } })} /></label>
          <label className={lbl}>Κείμενο κάρτας<input className={input} value={doc.calc.text} onChange={(e) => up({ calc: { ...doc.calc, text: e.target.value } })} /></label>
        </div>
        <div className="grid @3xl:grid-cols-3 gap-4">
          <ProductList {...listProps} label="Δίπλα στο BMI" help="π.χ. έξυπνες ζυγαριές" ids={doc.calc.recos.bmi} max={4} onChange={(ids) => up({ calc: { ...doc.calc, recos: { ...doc.calc.recos, bmi: ids } } })} />
          <ProductList {...listProps} label="Δίπλα στις θερμίδες" help="π.χ. smartwatches, trackers" ids={doc.calc.recos.tdee} max={4} onChange={(ids) => up({ calc: { ...doc.calc, recos: { ...doc.calc.recos, tdee: ids } } })} />
          <ProductList {...listProps} label="Δίπλα στη μέση/ύψος" help="π.χ. πιεσόμετρα, ζυγαριές" ids={doc.calc.recos.whtr} max={4} onChange={(ids) => up({ calc: { ...doc.calc, recos: { ...doc.calc.recos, whtr: ids } } })} />
        </div>
      </Section>

      <p className="m-0 text-eu-muted text-[length:var(--fs-13)]">Το My Wellness (μετρήσεις πελατών) δεν έχει ρυθμίσεις: τα δεδομένα μένουν μόνο στη συσκευή του πελάτη και δεν φαίνονται πουθενά στη διαχείριση.</p>
    </div>
  );
}
