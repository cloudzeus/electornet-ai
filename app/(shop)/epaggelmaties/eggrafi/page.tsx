import type { Metadata } from "next";
import { B2bApplyForm } from "@/components/epaggelmaties/B2bApplyForm";

export const metadata: Metadata = { title: "Αίτηση επαγγελματικού λογαριασμού", robots: { index: false, follow: false } };

const MSG: Record<string, { tone: "ok" | "bad"; text: string }> = {
  ok: { tone: "ok", text: "Το email επιβεβαιώθηκε. Η αίτηση πήγε στο τμήμα χονδρικής — θα σου απαντήσουμε με email." },
  already: { tone: "ok", text: "Η αίτησή σου είναι ήδη καταγεγραμμένη. Αν έχει εγκριθεί, δες στο email σου τον σύνδεσμο για τον κωδικό πρόσβασης." },
  expired: { tone: "bad", text: "Ο σύνδεσμος επιβεβαίωσης έληξε ή δεν είναι σωστός. Συμπλήρωσε ξανά τα στοιχεία για να σου στείλουμε νέο." },
};

export default async function B2bRegisterPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const m = MSG[(await searchParams).v ?? ""];
  return (
    <div className="eu-container">
      <div className="eu-canvas eu-gutter py-10 max-w-[640px] grid gap-5">
        <div className="grid gap-2">
          <h1 className="m-0 font-heading font-extrabold text-eu-ink text-[length:var(--fs-32)] leading-tight">Αίτηση λογαριασμού B2B</h1>
          <p className="m-0 text-eu-ink-3 text-[length:var(--fs-15)]">Τέσσερα πεδία και το ΑΦΜ της επιχείρησης. Τα στοιχεία της εταιρείας τα φέρνουμε από το μητρώο της ΑΑΔΕ.</p>
        </div>
        {m && <p role={m.tone === "bad" ? "alert" : "status"} className={`m-0 rounded-xl px-4 py-3 font-medium text-[length:var(--fs-14)] ${m.tone === "ok" ? "bg-eu-green/10 text-eu-green" : "bg-eu-red/10 text-eu-red"}`}>{m.text}</p>}
        <B2bApplyForm />
      </div>
    </div>
  );
}
