import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { RegistryCard } from "@/components/epaggelmaties/RegistryCard";

export const metadata: Metadata = {
  title: "Λογαριασμός χονδρικής για επαγγελματίες",
  description: "Ξενοδοχεία, εστίαση και γραφεία που παραγγέλνουν συσκευές σε ποσότητα. Εγγραφή με το ΑΦΜ της επιχείρησης.",
  // Δεν ανακοινώθηκε ακόμη: καμία σύνδεση από το site, εκτός sitemap, εκτός μηχανών αναζήτησης.
  robots: { index: false, follow: false },
};

const STEPS = [
  ["Συμπληρώνεις το ΑΦΜ και τα στοιχεία επικοινωνίας", "Η επωνυμία, η έδρα και η Δ.Ο.Υ. έρχονται από το μητρώο — δεν τα γράφεις εσύ"],
  ["Επιβεβαιώνεις το email σου", "Πατάς τον σύνδεσμο που σου στέλνουμε — μέχρι τότε δεν κρατάμε τίποτα"],
  ["Ελέγχουμε την αίτηση", "Μία εργάσιμη ημέρα· θα σε ειδοποιήσουμε στο email σου"],
  ["Ορίζεις κωδικό και μπαίνεις", "Με κωδικό, ή με τον λογαριασμό Microsoft ή Google της εταιρείας"],
];

const DEMO = { afm: "094127893", name: "ΞΕΝΟΔΟΧΕΙΑΚΕΣ ΕΠΙΧΕΙΡΗΣΕΙΣ ΑΙΓΑΙΟΥ Α.Ε.", profession: "Ξενοδοχεία και παρόμοια καταλύματα", address: "Λεωφ. Ποσειδώνος 48", zip: "16674", city: "Γλυφάδα", doyDescr: "ΦΑΕ ΠΕΙΡΑΙΑ", foundingDate: null, isActive: true };

export default function EpaggelmatiesPage() {
  return (
    <div className="eu-container">
      <div className="eu-canvas eu-gutter py-10 grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-12">
        <div className="grid gap-6">
          <div className="grid gap-3">
            <p className="m-0 font-bold uppercase tracking-[0.08em] text-eu-blue text-[length:var(--fs-12)]">Για επαγγελματίες</p>
            <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-40)] leading-[1.1]">Λογαριασμός χονδρικής για την επιχείρησή σου</h1>
            <p className="m-0 max-w-[46ch] text-eu-ink-3 text-[length:var(--fs-17)]">Ξενοδοχεία, εστίαση και γραφεία που παραγγέλνουν συσκευές σε ποσότητα. Εγγράφεσαι με το ΑΦΜ της επιχείρησης, εμείς ελέγχουμε τα στοιχεία και ανοίγουμε τον λογαριασμό.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/epaggelmaties/eggrafi" className="inline-flex items-center gap-2 rounded-xl bg-eu-blue px-5 py-3 font-bold text-white text-[length:var(--fs-15)] hover:bg-eu-blue-dark">
              Αίτηση εγγραφής <ArrowRight className="size-5" aria-hidden />
            </Link>
            <Link href="/eisodos" className="font-medium text-eu-blue text-[length:var(--fs-15)] underline">Έχω ήδη λογαριασμό</Link>
          </div>
          <ol className="m-0 grid list-none gap-4 p-0">
            {STEPS.map(([title, blurb], i) => (
              <li key={title} className="grid grid-cols-[2rem_1fr] items-start gap-3">
                <span className="grid size-8 place-items-center rounded-full bg-eu-navy font-mono tabular-nums font-bold text-white text-[length:var(--fs-14)]">{i + 1}</span>
                <span className="grid gap-1">
                  <strong className="font-semibold text-eu-ink text-[length:var(--fs-15)]">{title}</strong>
                  <span className="text-eu-ink-3 text-[length:var(--fs-14)]">{blurb}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div className="grid gap-2">
          <RegistryCard info={DEMO} />
          <p className="m-0 text-eu-muted text-[length:var(--fs-12)]">Παράδειγμα: έτσι δείχνουμε τα στοιχεία που φέρνουμε από το μητρώο, πριν υποβάλεις την αίτηση.</p>
        </div>
      </div>
    </div>
  );
}
