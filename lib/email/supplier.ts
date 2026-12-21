import { renderEmail, h1, p, button, note, otp, kv, table, esc, products as productRows, type Block, type EmailCtx } from "./layout-core";
import { KIND_LABEL, products, type Need } from "@/lib/suppliers/core";
import type { EmailTemplate } from "./templates";

/** Emails προς προμηθευτές. Ένα δεδομένο είναι κοινό σε όλα: `test` = «αυτό θα πήγαινε στον…», όσο η αποστολή είναι δοκιμαστική. */
interface Base { supplier: string; contact?: string | null; test?: string | null }
export interface RequestMail extends Base { number: string; due: string; needs: Need[]; products: number; /** σε πόσα από αυτά λείπει κάτι */ missing?: number; brands: string[]; message?: string | null; /** όνομα του Excel που πάει συνημμένο, null όταν δεν στέλνουμε */ attachment?: string | null; sender: string; url: string }
export interface OtpMail extends Base { code: string; minutes: number }
export interface ReminderMail extends Base { number: string; due: string; late: boolean; asked: string; needs: Need[]; text?: string | null; /** τι ζητήσαμε να διορθωθεί, όταν έχει ήδη στείλει αρχείο */ fix?: string | null; sender: string; url: string }
export interface MessageMail extends Base { number: string; text: string; sender: string; url: string; fix?: { due: string } | null }
export interface UpdatedMail extends Base { number: string; /** πόσα προϊόντα επιβεβαίωσε δικός μας άνθρωπος ότι ενημερώθηκαν */ count: number; /** «τιμές και φωτογραφίες», κενό αν έστειλε μόνο νέα προϊόντα */ what: string; items: { title: string; brand: string; image?: string | null; price: number; href: string }[]; left?: { count: number; due: string } | null; sender: string; url: string }
export interface ActivityMail { supplier: string; number: string; title: string; text: string; url: string; test?: string | null }

const testNote = (d: { test?: string | null }): Block[] => (d.test ? [note(`<b>Δοκιμή.</b> Κανονικά θα πήγαινε: ${esc(d.test)}. Ο προμηθευτής δεν το έλαβε.`, "warning")] : []);
const subject = (d: { test?: string | null }, s: string) => (d.test ? `[Δοκιμή] ${s}` : s);
const hello = (d: Base) => p(d.contact ? `Καλημέρα ${esc(d.contact)},` : "Καλημέρα σας,");
const sign = (d: { sender: string }) => p(`Με εκτίμηση,<br>${esc(d.sender)}, Euronics`);
const multi = (s: string) => esc(s).replace(/\n/g, "<br>");
const brandText = (d: { brands: string[]; supplier: string }) => (d.brands.length && d.brands.length <= 3 ? d.brands.join(", ") : d.supplier);
/** «2 από 36» δεν χωρά στον πίνακα του email· η πρόταση λέει ήδη τον αριθμό. */
const needRows = (needs: Need[]) => kv(needs.map((n) => [KIND_LABEL[n.kind], n.count ? products(n.count) : n.kind === "new" ? "Όσα προτείνετε" : "Όλα"]));

/** Τι ζητάμε, στα λόγια του προμηθευτή — μία γραμμή πίνακα ανά ανάγκη, με τον αριθμό δεξιά. */
const ASK_LABEL: Record<Need["kind"], string> = { prices: "Τιμή χονδρικής και διαθεσιμότητα", photos: "Φωτογραφίες (τουλάχιστον 3 ανά προϊόν)", content: "Περιγραφή και χαρακτηριστικά", new: "Νέα προϊόντα που δεν έχουμε ακόμη" };
const askTable = (needs: Need[]) => table(["Τι μας λείπει", "Σε πόσα προϊόντα"], needs.map((n) => [ASK_LABEL[n.kind], n.count ? n.count.toLocaleString("el-GR") : n.kind === "new" ? "όσα προτείνετε" : "σε όλα"]));

const t = <D,>(x: Omit<EmailTemplate<D>, "group">) => ({ ...x, group: "suppliers" }) as unknown as EmailTemplate;
const URL_ = "https://www.euronics.gr/promitheftes";

export const SUPPLIER_TEMPLATES: EmailTemplate[] = [
  t<RequestMail>({
    key: "supplier-request", name: "Προμηθευτής: τι χρειαζόμαστε", description: "Η πρόσκληση: τι πουλάμε από εκείνον, τι λείπει, μέχρι πότε, και ο σύνδεσμος για τη σελίδα του.", trigger: "Διαχείριση Προμηθειών → Νέο αίτημα",
    sample: () => ({ supplier: "ALPHA HELLAS ΑΕ", contact: null, number: "ΑΠ-2026-001", due: "Παρασκευή 18 Δεκεμβρίου", needs: [{ kind: "prices", count: 36 }, { kind: "photos", count: 8 }, { kind: "content", count: 14 }, { kind: "new" }], products: 36, missing: 21, attachment: "Euronics ΑΠ-2026-001.xlsx", brands: ["Alpha"], message: "Μας ενδιαφέρουν ιδιαίτερα τα στενά πλυντήρια, έως 45 εκ.", sender: "Ελένη", url: URL_ }),
    render: (d, ctx: EmailCtx) => {
      const now = d.needs.filter((n) => n.kind !== "new"), fresh = now.length < d.needs.length;
      const gap = d.missing && d.products ? `Σε ${d.missing.toLocaleString("el-GR")} από αυτά λείπει κάτι.` : "";
      return renderEmail(ctx, {
        subject: subject(d, !fresh ? `Τα προϊόντα ${brandText(d)} στο euronics.gr` : now.length ? `${brandText(d)}: τα σημερινά και τα νέα προϊόντα σας στην Euronics` : `${brandText(d)}: θα θέλαμε να δούμε νέα προϊόντα σας`), preheader: `Μέχρι την ${d.due}. ${gap || "Στέλνετε ό,τι έχετε ήδη έτοιμο."}`,
        blocks: [
          ...testNote(d),
          h1(d.products && d.missing ? `${products(d.products)} σας πωλούνται ήδη. Σε ${d.missing.toLocaleString("el-GR")} λείπει κάτι.` : fresh ? `Περισσότερα προϊόντα ${brandText(d)} στην Euronics` : `Τα προϊόντα ${brandText(d)} στο euronics.gr`),
          hello(d),
          p(`${d.products ? `πουλάμε σήμερα <b>${products(d.products)} σας</b> στο euronics.gr${gap && !d.missing ? ` και ${esc(gap.toLowerCase())}` : ""}. Για να τα βρίσκει ο πελάτης στα φίλτρα και στη σύγκριση, μας λείπουν τα παρακάτω` : "θα θέλαμε να βρίσκει ο πελάτης τα προϊόντα σας στα καταστήματά μας και στο euronics.gr. Χρειαζόμαστε"} — αν γίνεται μέχρι την <b>${esc(d.due)}</b>.`),
          askTable(d.needs),
          ...(d.attachment ? [note(`<b>Συνημμένο: ${esc(d.attachment)}.</b><br>Μία γραμμή ανά προϊόν σας: ό,τι ξέρουμε είναι ήδη γραμμένο, τα κίτρινα κελιά είναι τα κενά. Συμπληρώστε το και στείλτε το πίσω, όπως είναι.`)] : []),
          ...(d.message ? [note(multi(d.message), "warning")] : []),
          p(`<b>Στείλτε τα όπως σας βολεύει.</b> Δεχόμαστε και το δικό σας Excel, XML, PDF, φωτογραφίες ή έναν σύνδεσμο σε κοινό φάκελο.${fresh ? " Για προϊόντα που δεν έχουμε ακόμη, αρκεί μια λίστα με κωδικό, όνομα και τιμή." : ""}`),
          p("Στη σελίδα σας βλέπετε <b>ποιο προϊόν τι θέλει</b>, γραμμή‑γραμμή, και ανεβάζετε αρχεία από εκεί."),
          button("Ανοίξτε τη σελίδα σας", d.url), p(`Δεν χρειάζεται να φτιάξετε λογαριασμό: θα σας στείλουμε έναν κωδικό μίας χρήσης σε αυτό το email. Αν κάτι σας δυσκολέψει, τηλεφωνήστε μας στο ${esc(ctx.phone)}.`, { small: true }),
          sign(d), p(`Αναφορά: ${esc(d.number)}`, { small: true, muted: true }),
        ],
      });
    },
  }),
  t<OtpMail>({
    key: "supplier-otp", name: "Προμηθευτής: κωδικός μίας χρήσης", description: "Τα έξι ψηφία για την είσοδο στη σελίδα του προμηθευτή.", trigger: "«Στείλτε μου τον κωδικό» στη σελίδα προμηθευτών",
    sample: () => ({ supplier: "ALPHA HELLAS ΑΕ", code: "481902", minutes: 10 }),
    render: (d, ctx) => renderEmail(ctx, {
      subject: subject(d, `${d.code} είναι ο κωδικός σας για την Euronics`), preheader: `Ισχύει για ${d.minutes} λεπτά.`,
      blocks: [...testNote(d), h1("Ο κωδικός σας"), p("Γράψτε τον στη σελίδα που έχετε ανοιχτή."), otp(d.code), p(`Ισχύει για <b>${d.minutes} λεπτά</b> και για μία φορά.`), p("Αν δεν ζητήσατε εσείς κωδικό, αγνοήστε αυτό το email. Κανείς από την Euronics δεν θα σας τον ζητήσει στο τηλέφωνο.", { small: true })],
    }),
  }),
  t<ReminderMail>({
    key: "supplier-reminder", name: "Προμηθευτής: υπενθύμιση", description: "Ευγενική υπενθύμιση όταν δεν έχει ανέβει αρχείο. Φεύγει μόνη της ή με το κουμπί, με δικό σας κείμενο αν θέλετε.", trigger: "09:30 εργάσιμες, ή «Υπενθύμιση» στο αίτημα",
    sample: () => ({ supplier: "ALPHA HELLAS ΑΕ", contact: null, number: "ΑΠ-2026-001", due: "Παρασκευή 18 Δεκεμβρίου", late: false, asked: "7 Δεκεμβρίου", needs: [{ kind: "prices", count: 36 }], text: null, sender: "Ελένη", url: URL_ }),
    render: (d, ctx) => renderEmail(ctx, {
      subject: subject(d, d.fix ? `Υπενθύμιση: η διόρθωση στο αρχείο σας (${d.number})` : `Υπενθύμιση: ${d.needs.map((n) => KIND_LABEL[n.kind].toLowerCase()).join(", ")} για το euronics.gr`), preheader: d.late ? `Η προθεσμία ήταν ${d.due}.` : `Προθεσμία: ${d.due}.`,
      blocks: [
        ...testNote(d), h1("Μία μικρή υπενθύμιση"), hello(d),
        ...(d.text ? [p(multi(d.text))] : [p(`${d.fix ? `ευχαριστούμε για όσα στείλατε. Στις ${esc(d.asked)} σας ζητήσαμε μία διόρθωση και την περιμένουμε ακόμη.` : `στις ${esc(d.asked)} σας ζητήσαμε στοιχεία για τα προϊόντα σας και δεν τα έχουμε λάβει ακόμη.`} Η προθεσμία ${d.late ? "ήταν" : "είναι"} <b>${esc(d.due)}</b>.`)]),
        ...(d.fix ? [note(multi(d.fix))] : [needRows(d.needs), p("Αν έχετε ήδη ένα Excel, αρκεί να το ανεβάσετε όπως είναι.")]),
        button(d.fix ? "Ανεβάστε το διορθωμένο" : "Ανεβάστε το αρχείο", d.url), p("Θέλετε περισσότερο χρόνο ή τα στέλνει κάποιος συνάδελφός σας; Γράψτε μας από την ίδια σελίδα.", { small: true }),
        sign(d), p(`Αναφορά: ${esc(d.number)}`, { small: true, muted: true }),
      ],
    }),
  }),
  t<MessageMail>({
    key: "supplier-message", name: "Προμηθευτής: μήνυμα ή διόρθωση", description: "Ό,τι γράφει το προσωπικό στη συνομιλία του αιτήματος, ή τι θέλει διόρθωση στο αρχείο και μέχρι πότε.", trigger: "Μήνυμα ή «Ζήτα διόρθωση» στο αίτημα",
    sample: () => ({ supplier: "ALPHA HELLAS ΑΕ", contact: null, number: "ΑΠ-2026-001", text: "Στις γραμμές 18 έως 20 λείπουν τα barcode. Μπορείτε να τα συμπληρώσετε;", sender: "Ελένη", url: URL_, fix: { due: "Τετάρτη 23 Δεκεμβρίου" } }),
    render: (d, ctx) => renderEmail(ctx, {
      subject: subject(d, d.fix ? `Μία διόρθωση στο αρχείο σας (${d.number})` : `Μήνυμα από την Euronics (${d.number})`), preheader: d.text.slice(0, 90),
      blocks: [...testNote(d), h1(d.fix ? "Χρειαζόμαστε μία διόρθωση" : "Σας γράψαμε"), hello(d), ...(d.fix ? [p("ευχαριστούμε για το αρχείο. Πριν το χρησιμοποιήσουμε:")] : []), note(multi(d.text)), ...(d.fix ? [p(`Στείλτε μας το διορθωμένο μέχρι την <b>${esc(d.fix.due)}</b>.`)] : []), button(d.fix ? "Ανεβάστε το διορθωμένο" : "Απαντήστε", d.url), sign(d)],
    }),
  }),
  t<UpdatedMail>({
    key: "supplier-updated", name: "Προμηθευτής: τα προϊόντα ενημερώθηκαν", description: "Το ευχαριστούμε στο τέλος: πόσα προϊόντα του ενημερώθηκαν στο euronics.gr, δύο παραδείγματα και, αν υπάρχουν, πόσα τον περιμένουν ακόμη.", trigger: "«Ολοκληρώθηκε» στο αίτημα, με επιλογή για email",
    sample: () => ({ supplier: "ALPHA HELLAS ΑΕ", contact: null, number: "ΑΠ-2026-001", count: 28, what: "τιμές και φωτογραφίες", items: [{ title: "Alpha WM8014 Πλυντήριο ρούχων 8 kg", brand: "Alpha", price: 399, href: "/" }], left: { count: 4, due: "Τετάρτη 23 Δεκεμβρίου" }, sender: "Ελένη", url: URL_ }),
    render: (d, ctx) => renderEmail(ctx, {
      subject: subject(d, d.count === 1 ? "Ένα προϊόν σας ενημερώθηκε στο euronics.gr" : `${products(d.count)} σας ενημερώθηκαν στο euronics.gr`), preheader: d.left ? `Μένουν ${products(d.left.count)}.` : "Ευχαριστούμε για τα στοιχεία που στείλατε.",
      blocks: [
        ...testNote(d), h1("Τα προϊόντα σας ενημερώθηκαν"), hello(d),
        p(`ευχαριστούμε. Ελέγξαμε όσα στείλατε και <b>${products(d.count)} σας</b> είναι πλέον στο euronics.gr${d.what ? ` με τις νέες ${esc(d.what)}` : ""}.`),
        ...(d.items.length ? [productRows(ctx, d.items)] : []),
        ...(d.left ? [note(`<b>${products(d.left.count)} ${d.left.count === 1 ? "περιμένει" : "περιμένουν"} εσάς.</b> Στη σελίδα σας θα βρείτε τι λείπει από το καθένα. Μπορείτε να τα συμπληρώσετε μέχρι την ${esc(d.left.due)}.`), button(d.left.count === 1 ? "Δείτε το ένα που μένει" : `Δείτε τα ${d.left.count.toLocaleString("el-GR")} που μένουν`, d.url)] : [p("Αν αλλάξει τιμή ή βγει νέο μοντέλο, απαντήστε σε αυτό το email.")]),
        sign(d), p(`Αναφορά: ${esc(d.number)}`, { small: true, muted: true }),
      ],
    }),
  }),
  t<ActivityMail>({
    key: "supplier-activity", name: "Προσωπικό: ο προμηθευτής απάντησε", description: "Προς τον υπεύθυνο του αιτήματος: υποβολή, μήνυμα ή πρόταση νέας επαφής.", trigger: "Κίνηση του προμηθευτή στη σελίδα του",
    sample: () => ({ supplier: "ALPHA HELLAS ΑΕ", number: "ΑΠ-2026-001", title: "Υπέβαλε 2 αρχεία", text: "Τιμές Ιανουαρίου και φωτογραφίες για 8 προϊόντα.", url: "https://www.euronics.gr/admin/promithies" }),
    render: (d, ctx) => renderEmail(ctx, { subject: subject(d, `${d.supplier}: ${d.title}`), preheader: d.text.slice(0, 90), blocks: [...testNote(d), h1(d.title), p(`<b>${esc(d.supplier)}</b> · ${esc(d.number)}`), ...(d.text ? [note(multi(d.text))] : []), button("Ανοίξτε το αίτημα", d.url)] }),
  }),
];
