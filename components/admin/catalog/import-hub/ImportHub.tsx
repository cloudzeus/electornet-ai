"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, EyeOff, Loader2, PenLine, Plus } from "lucide-react";
import { ImportWizard } from "@/components/data-import/ImportWizard";
import { FileDrop } from "@/components/data-import/FileDrop";
import { DetectedFileCard } from "@/components/data-import/DetectedFileCard";
import { IntentPicker, type IntentOption } from "@/components/data-import/IntentPicker";
import { EnrichSources } from "@/components/data-import/EnrichSources";
import { BTN } from "@/components/data-import/tokens";
import { Button } from "@/components/ui/button";
import { suggestIntent, type FileKind } from "@/lib/data-import/detect";
import { detectedCard, hubTarget, HUB_MAX_MB, type HubIntent } from "@/lib/catalog/import-hub/hub-core";
import { handOff } from "@/lib/catalog/import-hub/hub-file";

type Inspected = { file: File; kind: FileKind; savedMapping: { id: string; name: string } | null };

/** Τα βήματα όπως θα τα δει ο χρήστης μέχρι το τέλος, ανάλογα με το αρχείο και τον σκοπό (τα επόμενα είναι στον οδηγό που ακολουθεί). */
const stepsOf = (k: FileKind | null, intent: HubIntent): string[] =>
  isMedia(k) ? ["Αρχείο", "Έλεγχος", "Εφαρμογή"] // φωτογραφίες: δεν δημιουργεί ούτε αλλάζει είδη — δεν υπάρχει τι να διαλέξει
  : intent === "deactivate" ? ["Αρχείο", "Τι θα γίνει", "Τι βρήκα", "Εκτέλεση"]
  : k?.kind === "template" ? ["Αρχείο", "Τι θα γίνει", "Έλεγχος", "Εφαρμογή"]
  : ["Αρχείο", "Τι θα γίνει", "Στήλες", "Προεπισκόπηση", "Εκτέλεση"];

/** Αρχείο φωτογραφιών / banners / βίντεο: μόνο πολυμέσα, κανένα στοιχείο είδους. */
const isMedia = (k: FileKind | null) => k?.kind === "template" && k.sub === "media";

const SOURCES = [{ key: "icecat", label: "Icecat", hint: "Χαρακτηριστικά και φωτογραφίες" }, { key: "eprel", label: "EPREL", hint: "Ενεργειακή κλάση, για συσκευές με ενεργειακή σήμανση" }];

/**
 * Κέντρο εισαγωγής (Euronics): λεπτός προσαρμογέας πάνω στα γενικά components του `components/data-import`. Ανέβασμα →
 * αναγνώριση (route inspect) → κάρτα → «Τι θέλεις να κάνεις» → ο οδηγός του σκοπού παίρνει το ίδιο αρχείο από τη μνήμη του
 * browser (`handOff`), χωρίς δεύτερο ανέβασμα και χωρίς να αποθηκευτεί πουθενά. Καμία εγγραφή σε SoftOne, βάση ή κατάστημα από εδώ.
 */
export function ImportHub() {
  const router = useRouter();
  const [busy, setBusy] = useState<"inspect" | "go" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [got, setGot] = useState<Inspected | null>(null);
  const [step, setStep] = useState<0 | 1>(0);
  const [intent, setIntent] = useState<HubIntent>("upsert");
  const [enrich, setEnrich] = useState<Record<string, boolean>>({ icecat: true, eprel: true });

  const inspect = async (file: File) => {
    setBusy("inspect"); setErr(null); setGot(null);
    try {
      const body = new FormData(); body.set("file", file);
      const r = await fetch("/api/admin/catalog/import-hub/inspect", { method: "POST", body });
      const j = await r.json().catch(() => ({ error: "Η ανάγνωση του αρχείου απέτυχε." }));
      if (!r.ok) throw new Error(j.error ?? "Η ανάγνωση του αρχείου απέτυχε.");
      setGot({ file, kind: j.kind, savedMapping: j.savedMapping ?? null });
      setIntent(suggestIntent(j.kind));
    } catch (e) { setErr((e as Error).message || "Η σύνδεση διακόπηκε — ξαναδοκίμασε."); } finally { setBusy(null); }
  };

  const go = () => {
    if (!got) return;
    setBusy("go"); setErr(null);
    router.push(hubTarget(got.kind.kind, intent, handOff(got.file), { icecat: !!enrich.icecat, eprel: !!enrich.eprel }));
  };

  const kind = got?.kind.kind ?? null;
  const media = isMedia(got?.kind ?? null);
  const card = got ? detectedCard(got.kind, got.savedMapping) : null;
  const isTemplate = kind === "template";
  const options: IntentOption<HubIntent>[] = [
    { value: "upsert", icon: <Plus />, title: "Νέα και συμπλήρωση", text: isTemplate ? "Δημιουργεί στο SoftOne και στο eshop όσα δεν υπάρχουν. Στα υπάρχοντα γράφει ό,τι άλλαξες στο αρχείο." : "Δημιουργεί στο SoftOne και στο eshop όσα δεν υπάρχουν πουθενά. Στα υπάρχοντα συμπληρώνει μόνο τα κενά." },
    { value: "fill", icon: <PenLine />, title: "Μόνο συμπλήρωση υπαρχόντων", text: "Δεν δημιουργεί κανένα είδος. Συμπληρώνει όσα υπάρχουν ήδη στο SoftOne, μαζί με όσα λείπουν για να φανούν στο eshop· τα υπόλοιπα μένουν εκτός, ως «δεν υπάρχει»." },
    { value: "deactivate", icon: <EyeOff />, title: "Απενεργοποίηση", text: "Βγάζει από το eshop τα είδη του αρχείου. Δεν διαγράφει τίποτα· πρώτα βλέπεις ποιο είναι κάθε είδος και διαλέγεις αν φεύγει μόνο από το eshop ή και από το SoftOne.",
      ...(kind && kind !== "keys" ? { warn: "Συνήθως γίνεται με λίστα κωδικών, όχι με τιμοκατάλογο" } : {}) },
  ];
  const why = kind === "keys"
    ? "Προτείνω «Απενεργοποίηση», γιατί το αρχείο έχει μόνο κωδικούς, χωρίς περιγραφή ή τιμή."
    : "Προτείνω «Νέα και συμπλήρωση»: όσα δεν βρεθούν στο SoftOne δημιουργούνται και τα υπάρχοντα συμπληρώνονται. Τι ακριβώς θα γίνει σε κάθε γραμμή το βλέπεις στην προεπισκόπηση, πριν γραφτεί οτιδήποτε.";
  const nextLabel = intent === "deactivate" ? "Συνέχεια: τι βρήκα" : isTemplate ? "Συνέχεια: έλεγχος αρχείου" : "Συνέχεια: στήλες";

  return (
    <ImportWizard
      title={step === 0 ? "Εισαγωγή προϊόντων από αρχείο" : "Τι θέλεις να κάνεις με αυτό το αρχείο;"}
      crumbs={<>Κατάλογος › Κέντρο εισαγωγής{got && step === 1 ? ` › ${got.file.name}` : ""}</>}
      steps={stepsOf(got?.kind ?? null, intent)} current={step}>
      {step === 0 ? (
        <>
          <div data-help="hub.upload"><FileDrop onFile={inspect} maxMb={HUB_MAX_MB} busy={busy === "inspect"} fileName={got?.file.name} error={err} /></div>
          {got && card && (
            <div data-help="hub.detected" className="max-w-[40rem]">
              <DetectedFileCard kind={got.kind.kind} title={card.title} meta={card.meta} memory={card.memory} checks={card.checks} next={card.next}
                onContinue={() => (media ? go() : setStep(1))} onReject={() => { setGot(null); setErr(null); }} rejectLabel="Δεν είναι αυτό: άλλο αρχείο" />
            </div>
          )}
        </>
      ) : (
        <>
          <div data-help="hub.intent"><IntentPicker name="hub-intent" options={options} value={intent} onChange={setIntent} recommended={got ? suggestIntent(got.kind) : undefined} why={why} /></div>
          {intent !== "deactivate" && (
            <EnrichSources sources={SOURCES} value={enrich} onChange={setEnrich} title="Συμπλήρωση κενών από Icecat και EPREL"
              hint="Βρίσκει χαρακτηριστικά, φωτογραφίες και ενεργειακή κλάση από τις επίσημες βάσεις. Συμπληρώνει μόνο ό,τι λείπει· το αρχείο σου έχει προτεραιότητα." />
          )}
          {err && <p role="alert" className="m-0 text-destructive text-[length:var(--fs-14)]">{err}</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <Button variant="outline" className={`${BTN} @max-2xl:flex-1`} disabled={busy === "go"} onClick={() => setStep(0)}><ArrowLeft className="size-[18px]" aria-hidden />Πίσω</Button>
            <Button className={`${BTN} @max-2xl:flex-1`} disabled={busy === "go"} onClick={go}>
              {busy === "go" ? <Loader2 className="size-[18px] animate-spin motion-reduce:animate-none" aria-hidden /> : null}{nextLabel}{busy !== "go" && <ArrowRight className="size-[18px]" aria-hidden />}
            </Button>
          </div>
        </>
      )}
    </ImportWizard>
  );
}
