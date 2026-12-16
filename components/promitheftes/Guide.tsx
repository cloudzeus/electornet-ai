import type { ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, CodeXml, Download, FileSpreadsheet, FolderOpen, Info, Layers, Link2, Lock, TrendingUp, X, type LucideIcon } from "lucide-react";
import { Card, focusRing } from "@/components/synergaton/ui";
import Image from "@/components/ui/Image";
import { FILE_MB } from "@/lib/suppliers/core";

/** Ο οδηγός αρχείων: ίδιο κείμενο για τον προμηθευτή και για όποιον από εμάς τον βοηθά στο τηλέφωνο. */
const WAYS: { icon: LucideIcon; title: string; sub: string; steps: string[]; tip: string }[] = [
  { icon: FileSpreadsheet, title: "Έχω τιμοκατάλογο σε Excel", sub: "Ο πιο γρήγορος τρόπος. Κρατάτε τις στήλες σας όπως είναι.", steps: ["Ανοίξτε το αίτημα από το email που σας στείλαμε.", "Ανεβάστε το αρχείο στον «Τιμοκατάλογο». Σας δείχνουμε τι διαβάσαμε και πώς θα φαίνεται ένα προϊόν σας στο euronics.gr.", "Δεχτείτε ή αλλάξτε τις διορθώσεις που προτείνουμε.", "Στείλτε όσα είναι έτοιμα. Τα υπόλοιπα σας περιμένουν εκεί."], tip: "Κάθε προϊόν σε μία γραμμή, με barcode ή κωδικό μοντέλου. Γράψτε αν οι τιμές έχουν ΦΠΑ." },
  { icon: Download, title: "Δεν έχω δικό μου αρχείο", sub: "Κατεβάζετε Excel με τα προϊόντα σας ήδη γραμμένα και συμπληρώνετε τα κενά.", steps: ["Στο αίτημα πατήστε «Excel με τα προϊόντα σας».", "Συμπληρώστε τα κίτρινα κελιά.", "Ανεβάστε το στο ίδιο σημείο, δείτε τον έλεγχο και υποβάλετε."], tip: "Μην αλλάξετε την πρώτη στήλη. Είναι ο κωδικός που ενώνει τη γραμμή με το προϊόν." },
  { icon: CodeXml, title: "Στέλνω XML feed", sub: "Μας δίνετε έναν σύνδεσμο και διαβάζουμε από εκεί.", steps: ["Στο αίτημα πατήστε «Στείλτε σύνδεσμο».", "Γράψτε τη διεύθυνση του XML.", "Πείτε μας στο μήνυμα κάθε πότε αλλάζει και υποβάλετε."], tip: "Ο σύνδεσμος πρέπει να ανοίγει χωρίς VPN. Αν έχει κωδικό, μην τον γράψετε σε email ή μήνυμα. Πείτε μας και θα σας καλέσουμε." },
  { icon: FolderOpen, title: "Έχω φάκελο με φωτογραφίες", sub: `Σε ένα ή περισσότερα ZIP, έως ${FILE_MB} MB το καθένα.`, steps: ["Ονομάστε κάθε φωτογραφία με το barcode ή το μοντέλο.", "Συμπιέστε τον φάκελο σε ZIP.", "Ανεβάστε το στις «Φωτογραφίες» και υποβάλετε."], tip: "Για δεύτερη και τρίτη φωτογραφία βάλτε αριθμό στο τέλος, π.χ. 6942351485327_2.jpg. Για μεγαλύτερο φάκελο στείλτε σύνδεσμο." },
  { icon: Link2, title: "Οι φωτογραφίες είναι σε σύνδεσμο", sub: "Βάζετε τους συνδέσμους σε στήλες του Excel, έναν σε κάθε κελί.", steps: ["Μία στήλη για κάθε φωτογραφία.", "Δοκιμάστε έναν σύνδεσμο σε ανώνυμο παράθυρο.", "Ανεβάστε το Excel στο αίτημα. Ελέγχουμε έναν έναν τους συνδέσμους και σας λέμε ποιοι δεν ανοίγουν."], tip: "Πρέπει να ανοίγει κατευθείαν η εικόνα. Σύνδεσμοι από Drive ή Dropbox συνήθως ζητούν είσοδο." },
  { icon: Layers, title: "Δουλεύω με PIM ή Keyvoto", sub: "Παίρνουμε τα στοιχεία από εκεί που τα έχετε ήδη.", steps: ["Γράψτε μας στα μηνύματα ποιο σύστημα χρησιμοποιείτε.", "Θα σας πούμε τι πρόσβαση χρειαζόμαστε.", "Μέχρι τότε αρκεί μία εξαγωγή σε Excel ή XML."], tip: "Με το Keyvoto συνεργαζόμαστε ήδη." },
];
const MUST = ["Barcode (EAN) ή κωδικός μοντέλου", "Όνομα προϊόντος", "Λιανική τιμή με ΦΠΑ", "Μία φωτογραφία σε λευκό φόντο", "Ενεργειακή κλάση, όπου την απαιτεί ο νόμος"];
const MORE = ["Πλάτος, ύψος, βάθος σε εκατοστά και βάρος σε κιλά", "Τρεις ή περισσότερες φωτογραφίες", "Περιγραφή δύο ή τριών προτάσεων", "Τα χαρακτηριστικά της κατηγορίας, όπως λίτρα ή στροφές", "Εγγύηση σε μήνες και οδηγίες χρήσης σε PDF"];
const PICS: [string, boolean, string, string][] = [["p1", true, "Κύρια", "Όλο το προϊόν, λευκό φόντο, 1500 pixel και πάνω"], ["p3", true, "Δεύτερη", "Άλλη γωνία ή λεπτομέρεια"], ["p6", true, "Στο τέλος", "Σχέδιο με διαστάσεις"], ["p5", false, "Όχι για κύρια", "Κείμενο και λογότυπα πάνω στην εικόνα"], ["p7", false, "Όχι για κύρια", "Πολλές εικόνες σε μία"]];
const FIXES = [["6,94235E+12", "6942351485327", "Το Excel μετατρέπει το barcode σε αριθμό. Κάντε τη στήλη «Κείμενο»."], ["704 mm", "70,4 εκ.", "Όλες οι διαστάσεις σε εκατοστά."], ["WASHER-DRY HSN", "Hisense Πλυντήριο-στεγνωτήριο", "Όνομα όπως θα το έλεγε ο πελάτης, στα ελληνικά."]];

const h2 = "m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)]";
const List = ({ icon: Icon, tone, title, items }: { icon: LucideIcon; tone: string; title: string; items: string[] }) => (
  <div className="grid content-start gap-3"><h3 className={`m-0 flex items-center gap-2 font-bold text-[length:var(--fs-16)] ${tone}`}><Icon className="size-5 shrink-0" aria-hidden />{title}</h3><ul className="m-0 grid list-none gap-2 p-0">{items.map((x) => <li key={x} className="flex gap-2 text-eu-ink-2 text-[length:var(--fs-15)]"><Check className="mt-1 size-4 shrink-0 text-eu-green" aria-hidden />{x}</li>)}</ul></div>
);

export function Guide({ extra }: { extra?: ReactNode }) {
  return (
    <div className="grid gap-6">
      {extra}
      <section aria-label="Τρόποι αποστολής" data-help="suppliers.guide.ways" className="grid gap-2">
        {WAYS.map((w, i) => (
          <details key={w.title} name="tropos" open={i === 0} className="group rounded-2xl border border-eu-line bg-white">
            <summary className={`grid min-h-16 cursor-pointer list-none grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl p-4 [&::-webkit-details-marker]:hidden ${focusRing}`}>
              <w.icon className="size-6 text-eu-blue" aria-hidden />
              <span><b className="block text-eu-ink text-[length:var(--fs-17)]">{w.title}</b><span className="text-eu-ink-3 text-[length:var(--fs-15)]">{w.sub}</span></span>
              <ChevronDown className="size-5 text-eu-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
            </summary>
            <div className="grid max-w-[70ch] gap-4 px-4 pb-5 sm:pl-14">
              <ol className="m-0 grid list-none gap-3 p-0">{w.steps.map((s, j) => <li key={s} className="flex gap-3 text-eu-ink-2 text-[length:var(--fs-16)]"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-eu-chip font-bold text-eu-blue text-[length:var(--fs-14)]">{j + 1}</span>{s}</li>)}</ol>
              <p className="m-0 flex gap-2 rounded-xl bg-eu-surface p-3 text-eu-ink-2 text-[length:var(--fs-15)]"><Info className="mt-0.5 size-5 shrink-0 text-eu-blue" aria-hidden />{w.tip}</p>
            </div>
          </details>
        ))}
      </section>
      <Card data-help="suppliers.guide.fields" className="grid gap-4 p-4 sm:p-6"><h2 className={h2}>Τι χρειαζόμαστε για κάθε προϊόν</h2><div className="grid gap-6 md:grid-cols-2"><List icon={Lock} tone="text-[#b3261e]" title="Χωρίς αυτά δεν ανεβαίνει" items={MUST} /><List icon={TrendingUp} tone="text-eu-blue" title="Με αυτά βρίσκεται και συγκρίνεται" items={MORE} /></div></Card>
      <Card data-help="suppliers.guide.photos" className="grid gap-4 p-4 sm:p-6"><h2 className={h2}>Ποιες φωτογραφίες περνούν</h2>
        <ul className="m-0 grid list-none grid-cols-2 gap-4 p-0 md:grid-cols-3 lg:grid-cols-5">{PICS.map(([p, good, title, why]) => <li key={p} className="grid content-start gap-2"><div className={`grid aspect-square place-items-center overflow-hidden rounded-xl border-2 bg-white p-2 ${good ? "border-[#c4e2cf]" : "border-[#f5c6c1]"}`}><Image src={`/promitheftes/${p}.webp`} alt={`Παράδειγμα: ${why}`} width={260} height={260} className="max-h-full w-auto object-contain" /></div><p className={`m-0 flex items-center gap-1.5 font-bold text-[length:var(--fs-15)] ${good ? "text-eu-green" : "text-[#b3261e]"}`}>{good ? <Check className="size-4 shrink-0" aria-hidden /> : <X className="size-4 shrink-0" aria-hidden />}{title}</p><p className="m-0 text-eu-ink-3 text-[length:var(--fs-14)]">{why}</p></li>)}</ul></Card>
      <Card data-help="suppliers.guide.mistakes" className="grid gap-4 p-4 sm:p-6"><h2 className={h2}>Συχνά λάθη</h2>
        <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">{FIXES.map(([was, now, why]) => <li key={was} className="grid content-start gap-2"><p className="m-0 flex flex-wrap items-center gap-2 text-[length:var(--fs-15)]"><del className="rounded-lg bg-[#fdecea] px-2 py-1 text-[#b3261e]">{was}</del><ArrowRight className="size-4 text-eu-muted" aria-label="σωστά" /><ins className="rounded-lg bg-[#e8f4ec] px-2 py-1 font-bold text-eu-green no-underline">{now}</ins></p><p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">{why}</p></li>)}</ul></Card>
    </div>
  );
}
