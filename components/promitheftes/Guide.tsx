import type { ReactNode } from "react";
import { Check, ChevronDown, CodeXml, Download, FileSpreadsheet, Images, MailOpen, MessageCircle, X, type LucideIcon } from "lucide-react";
import { Card, focusRing } from "@/components/synergaton/ui";
import Image from "@/components/ui/Image";

/**
 * Ο οδηγός αρχείων: ίδιος για τον προμηθευτή και για όποιον από εμάς τον βοηθά στο τηλέφωνο.
 * Πρέπει να διαβάζεται σε ένα λεπτό. Τον έλεγχο τον κάνει το σύστημα, άρα ό,τι αφορά λίγους μπαίνει στις «Ειδικές περιπτώσεις».
 */
const tile = "grid place-items-center gap-1 rounded-xl border border-eu-line bg-white px-3 py-2.5 font-bold text-eu-ink-2 text-[length:var(--fs-13)]";
const STEPS: { title: string; text: string; pic: ReactNode }[] = [
  { title: "Ανοίξτε το email μας", text: "Πατάτε το κουμπί και μπαίνετε με έναν κωδικό που σας στέλνουμε. Δεν χρειάζεται λογαριασμός.",
    pic: <span className="grid justify-items-center gap-2.5 rounded-xl border border-eu-line bg-white p-3"><MailOpen className="size-7 text-eu-blue" /><span className="whitespace-nowrap rounded-full bg-eu-navy px-3 py-1.5 font-bold text-white text-[length:var(--fs-13)]">Ανοίξτε τη σελίδα σας</span></span> },
  { title: "Ανεβάστε ό,τι έχετε", text: "Excel, XML ή φωτογραφίες, όπως ακριβώς τα έχετε. Μην αλλάξετε τίποτα.",
    pic: <span className="flex gap-2"><span className={tile}><FileSpreadsheet className="size-7 text-eu-green" />Excel</span><span className={tile}><CodeXml className="size-7 text-eu-blue" />XML</span><span className={tile}><Images className="size-7 text-[#9a6412]" />Φωτό</span></span> },
  { title: "Δείτε το και στείλτε το", text: "Σας δείχνουμε πώς θα φαίνεται το προϊόν σας. Αν λείπει κάτι, το βλέπετε εκεί.",
    pic: <span className="flex w-44 items-center gap-3 rounded-xl border border-eu-line bg-white p-3"><Image src="/promitheftes/p1.webp" alt="" width={44} height={75} className="h-16 w-auto object-contain" /><span className="grid gap-1.5"><span className="font-bold text-eu-ink text-[length:var(--fs-15)]">749,00 €</span><span className="flex items-center gap-1 font-bold text-eu-green text-[length:var(--fs-13)]"><Check className="size-4" />Έτοιμο</span></span></span> },
];
const HAVE: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: FileSpreadsheet, title: "Έχω Excel ή XML", text: "Ανεβάστε το όπως είναι. Καταλαβαίνουμε τις δικές σας στήλες." },
  { icon: Images, title: "Έχω φωτογραφίες", text: "Ανεβάστε όλον τον φάκελο ή ένα ZIP. Αν το όνομα έχει το μοντέλο ή το barcode, βρίσκουν μόνες τους το προϊόν." },
  { icon: Download, title: "Δεν έχω κάτι έτοιμο", text: "Κατεβάστε το δικό μας Excel. Έχει ήδη τα προϊόντα σας και συμπληρώνετε τα κίτρινα κελιά." },
];
const NEED = [["Barcode ή μοντέλο", "5200000000016"], ["Όνομα", "Ψυγειοκαταψύκτης 336 λίτρων, inox"], ["Λιανική τιμή με ΦΠΑ", "749,00 €"], ["Φωτογραφία", "Με λευκό φόντο"]];
const SPECIAL = [
  ["Έχω μόνο τη διεύθυνση του XML", "Πατήστε «Στείλτε σύνδεσμο» και γράψτε τη. Διαβάζουμε και το XML που έχετε για Skroutz, BestPrice ή Google."],
  ["Το XML μου ζητά κωδικό", "Κατεβάστε το αρχείο στον υπολογιστή σας και ανεβάστε το."],
  ["Το Excel χάλασε τα barcode", "Αν βλέπετε 5,2E+12, κάντε τη στήλη «Κείμενο» και γράψτε τα ξανά."],
  ["Οι φωτογραφίες μου είναι σε συνδέσμους", "Βάλτε τους σε στήλες του Excel, έναν σε κάθε κελί. Ο σύνδεσμος πρέπει να ανοίγει κατευθείαν την εικόνα."],
  ["Το προϊόν έχει ενεργειακή ετικέτα", "Γράψτε και την ενεργειακή κλάση. Τη ζητά ο νόμος."],
  ["Δουλεύω με PIM ή Keyvoto", "Γράψτε μας ποιο σύστημα έχετε. Μέχρι να συνδεθούμε, αρκεί μία εξαγωγή σε Excel."],
];

const h2 = "m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-20)]";
const body = "m-0 text-eu-ink-2 text-[length:var(--fs-16)]";
const Photo = ({ src, good, title, why }: { src: string; good: boolean; title: string; why: string }) => (
  <figure className="m-0 grid content-start gap-2">
    <div className={`relative aspect-square overflow-hidden rounded-xl border-2 bg-white ${good ? "border-eu-green" : "border-[#b3261e]"}`}><Image src={src} alt="" width={260} height={260} className="absolute inset-3 size-[calc(100%-1.5rem)] object-contain" /></div>
    <figcaption><b className={`flex items-center gap-1.5 text-[length:var(--fs-16)] ${good ? "text-eu-green" : "text-[#b3261e]"}`}>{good ? <Check className="size-5 shrink-0" aria-hidden /> : <X className="size-5 shrink-0" aria-hidden />}{title}</b><span className="text-eu-ink-2 text-[length:var(--fs-15)]">{why}</span></figcaption>
  </figure>
);

export function Guide() {
  return (
    <div className="grid gap-6">
      <ol data-help="suppliers.guide.steps" className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">
        {STEPS.map((s, i) => <li key={s.title}><Card className="grid h-full content-start gap-4 p-4 sm:p-5">
          <span aria-hidden className="grid h-36 place-items-center rounded-xl bg-eu-chip">{s.pic}</span>
          <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1"><span aria-hidden className="row-span-2 grid size-9 place-items-center rounded-full bg-eu-navy font-extrabold text-white text-[length:var(--fs-16)]">{i + 1}</span><h2 className="m-0 self-center font-heading font-extrabold text-eu-ink text-[length:var(--fs-18)]">{s.title}</h2><p className={body}>{s.text}</p></div>
        </Card></li>)}
      </ol>
      <section data-help="suppliers.guide.ways" className="grid gap-3"><h2 className={h2}>Τι έχετε στα χέρια σας;</h2>
        <ul className="m-0 grid list-none gap-4 p-0 md:grid-cols-3">{HAVE.map((w) => <li key={w.title}><Card className="grid h-full grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3 gap-y-1 p-4 sm:p-5"><w.icon className="size-6 text-eu-blue" aria-hidden /><h3 className="m-0 font-bold text-eu-ink text-[length:var(--fs-17)]">{w.title}</h3><p className={`col-start-2 ${body}`}>{w.text}</p></Card></li>)}</ul></section>
      <div className="grid gap-4 md:grid-cols-2">
        <Card data-help="suppliers.guide.fields" className="grid content-start gap-4 p-4 sm:p-6"><h2 className={h2}>Κάθε προϊόν θέλει μόνο αυτά</h2>
          <dl className="m-0 grid gap-0">{NEED.map(([k, v]) => <div key={k} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 border-t border-eu-line py-3 first:border-t-0 first:pt-0"><Check className="row-span-2 mt-0.5 size-5 text-eu-green" aria-hidden /><dt className="font-bold text-eu-ink text-[length:var(--fs-16)]">{k}</dt><dd className="m-0 text-eu-ink-3 tabular-nums text-[length:var(--fs-15)]">{v}</dd></div>)}</dl>
          <p className={body}>Έχετε και διαστάσεις ή περιγραφή; Στείλτε τα. Ο πελάτης τα ψάχνει πριν αγοράσει.</p></Card>
        <Card data-help="suppliers.guide.photos" className="grid content-start gap-4 p-4 sm:p-6"><h2 className={h2}>Η πρώτη φωτογραφία</h2>
          <div className="grid grid-cols-2 gap-4"><Photo src="/promitheftes/p1.webp" good title="Έτσι" why="Όλο το προϊόν, σε λευκό φόντο" /><Photo src="/promitheftes/p5.webp" good={false} title="Όχι έτσι" why="Με λόγια και λογότυπα πάνω" /></div></Card>
      </div>
      <details data-help="suppliers.guide.special" className="group rounded-2xl border border-eu-line bg-white">
        <summary className={`flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 rounded-2xl p-4 font-bold text-eu-ink text-[length:var(--fs-17)] sm:px-6 [&::-webkit-details-marker]:hidden ${focusRing}`}>Ειδικές περιπτώσεις<ChevronDown className="size-5 text-eu-muted transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
        <dl className="m-0 grid gap-x-8 gap-y-5 px-4 pb-6 sm:px-6 md:grid-cols-2">{SPECIAL.map(([q, a]) => <div key={q}><dt className="font-bold text-eu-ink text-[length:var(--fs-16)]">{q}</dt><dd className="m-0 text-eu-ink-2 text-[length:var(--fs-16)]">{a}</dd></div>)}</dl>
      </details>
      <p className={`flex items-center gap-2 ${body}`}><MessageCircle className="size-5 shrink-0 text-eu-blue" aria-hidden />Κολλήσατε κάπου; Γράψτε μας στα μηνύματα, μέσα στη σελίδα σας.</p>
    </div>
  );
}
