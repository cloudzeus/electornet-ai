import type { Schedule } from "./due";

/** `idle` = δεν υπήρχε δουλειά: δεν γράφεται στο ιστορικό, για να μη σβήνει το τελευταίο ουσιαστικό μήνυμα. */
export interface JobResult { ok: boolean; message: string; idle?: boolean }
export interface JobDef {
  key: string;
  label: string;
  schedule: Schedule;
  /** Εργασίες της ίδιας ομάδας δεν τρέχουν ποτέ ταυτόχρονα */
  group: string;
  /** Μέγιστη διάρκεια — μετά το lock θεωρείται εγκαταλειμμένο (π.χ. ο server έπεσε στη μέση) */
  maxMin: number;
  /**
   * «Βαριά»: διαβάζει ή γράφει μαζικά (SoftOne, εικόνες, AI) και ανεβάζει τη μνήμη. Δύο βαριές δεν τρέχουν ποτέ μαζί,
   * και καμία δεν ξεκινά όταν η μνήμη είναι πάνω από το μαλακό όριο (`HEALTH_MEM_SOFT_MB`) — βλ. `due.ts`.
   */
  heavy?: boolean;
  /** `trigger` = «manual» από «Τρέξε τώρα»· οι περισσότερες εργασίες το αγνοούν */
  run: (trigger: "cron" | "manual") => Promise<JobResult>;
}

/** Οι αυτόματες εργασίες. Νέα εργασία = μία γραμμή εδώ· ο scheduler και η σελίδα συγχρονισμών τη βλέπουν μόνες τους. */
export const JOBS: JobDef[] = [
  {
    key: "db-backup", label: "Αντίγραφο ασφαλείας βάσης → Bunny Storage (κρυπτογραφημένο)", schedule: { dailyAt: [2, 30] }, group: "backup", maxMin: 10, heavy: true,
    run: async () => {
      const r = await (await import("@/lib/backup/run")).runBackup("cron");
      return { ok: r.ok, message: r.ok ? `${((r.bytes ?? 0) / 1024).toFixed(0)} KB${r.encrypted ? " · AES-256" : " · ΧΩΡΙΣ κρυπτογράφηση"} σε ${(r.ms / 1000).toFixed(0)}″${r.pruned ? ` · ${r.pruned} παλιά διαγράφηκαν` : ""}` : r.error ?? "Απέτυχε" };
    },
  },
  {
    key: "softone-catalog-delta", label: "Κατάλογος SoftOne → κατάστημα (αλλαγές)", schedule: { everyMin: 30 }, group: "softone-catalog", maxMin: 20, heavy: true,
    run: async () => (await import("@/lib/softone/catalog-job")).runCatalogJob("delta", "cron"),
  },
  {
    key: "softone-prices", label: "Τιμές SoftOne (Τιμή Web) → κατάστημα", schedule: { everyMin: 10 }, group: "softone-catalog", maxMin: 5,
    run: async () => (await import("@/lib/softone/catalog-job")).runPriceJob("cron"),
  },
  {
    key: "softone-dims", label: "Διαστάσεις & βάρος SoftOne (Βάρος, Μήκος, Πλάτος, Ύψος, Μάζα, Διάσταση 1-3) → κατάστημα", schedule: { everyMin: 10 }, group: "softone-catalog", maxMin: 8,
    run: async () => (await import("@/lib/catalog/dims-missing")).runDimsJob(),
  },
  {
    key: "softone-catalog-full", label: "Κατάλογος SoftOne → κατάστημα (πλήρης, εντοπίζει όσα αφαιρέθηκαν)", schedule: { dailyAt: [3, 30] }, group: "softone-catalog", maxMin: 40, heavy: true,
    run: async () => (await import("@/lib/softone/catalog-job")).runCatalogJob("full", "cron"),
  },
  {
    key: "softone-lookups", label: "Πίνακες αναφοράς SoftOne (ΦΠΑ, μονάδες, μάρκες…)", schedule: { dailyAt: [3, 0] }, group: "softone-lookups", maxMin: 20, heavy: true,
    run: async () => {
      const r = await (await import("@/lib/softone/lookups")).syncAllLookups("cron");
      const bad = r.filter((x) => !x.ok);
      return { ok: !bad.length, message: bad.length ? `${bad.length} από ${r.length} πίνακες απέτυχαν: ${bad.map((b) => `${b.kind} (${"error" in b ? b.error : "σφάλμα"})`).join(", ")}` : `${r.length} πίνακες ενημερώθηκαν χωρίς σφάλμα` };
    },
  },
  {
    // κάθε 2 ώρες σε ώρες γραφείου (εντολή 27/11/2026): οι μετασχηματισμοί γίνονται από το προσωπικό μέσα στη μέρα
    key: "order-erp-stages", label: "Πορεία παραγγελιών στο SoftOne → κατάσταση παραγγελίας και ενημέρωση πελάτη (Παραγγελίες → Ρυθμίσεις ενημέρωσης)", schedule: { window: [9, 17], stepMin: 120 }, group: "order-erp-stages", maxMin: 30,
    run: async () => (await import("@/lib/orders/erp-stages")).runErpStages(),
  },
  {
    key: "unpaid-orders", label: "Απλήρωτες online παραγγελίες: αντιστοίχιση με τις ολοκληρωμένες συναλλαγές της Viva (χωρίς webhook), email με σύνδεσμο πληρωμής στον πελάτη και ενημέρωση προσωπικού στα 30′, ακύρωση στις 24 ώρες", schedule: { everyMin: 5 }, group: "unpaid-orders", maxMin: 5,
    run: async () => {
      const m = await import("@/lib/payments/order-payment");
      // πρώτα η αντιστοίχιση: όποιος πλήρωσε δεν παίρνει υπενθύμιση ούτε ακύρωση
      const s = await m.sweepViva().catch((e: Error) => ({ settled: [] as string[], onCancelled: [] as string[], error: e.message }));
      const r = await m.remindUnpaidOnline(), c = await m.cancelUnpaidOnline(24);
      const err = "error" in s ? s.error : null;
      return {
        ok: !err && !s.onCancelled.length,
        message: [s.settled.length ? `Viva: πληρωμένες χωρίς webhook ${s.settled.join(", ")}` : "", s.onCancelled.length ? `Viva: πληρωμή σε ΑΚΥΡΩΜΕΝΗ παραγγελία ${s.onCancelled.join(", ")} — έλεγχος από το προσωπικό` : "", err ? `Viva: η λίστα συναλλαγών απέτυχε (${err})` : "", `${r.sent} υπενθυμίσεις · ${c.cancelled} ακυρώσεις`].filter(Boolean).join(" · "),
        idle: !s.settled.length && !s.onCancelled.length && !err && !r.sent && !c.cancelled,
      };
    },
  },
  {
    // shortcut: γενέθλια, προσωπικές προσφορές και newsletters τρέχουν ακόμη μόνο από το /api/cron/promos· αν το εξωτερικό cron δεν καλείται, θέλουν κι αυτά εργασία εδώ
    key: "cart-reminders", label: "Υπενθύμιση καλαθιού με email (Προσφορές → Κανόνες: πελάτες με λογαριασμό και συγκατάθεση)", schedule: { everyMin: 15 }, group: "cart-reminders", maxMin: 10,
    run: async () => {
      const r = await (await import("@/lib/promo/jobs")).runCartReminders({ force: true });
      return "skipped" in r ? { ok: true, message: "Κλειστή στους Κανόνες προσφορών", idle: true } : { ok: true, message: `${r.sent} υπενθυμίσεις από ${r.carts} καλάθια`, idle: !r.sent };
    },
  },
  {
    key: "category-ops", label: "Μετακινήσεις κατηγοριών προς SoftOne (συνέχεια μετά από διακοπή)", schedule: { everyMin: 1 }, group: "category-ops", maxMin: 6,
    run: async () => (await import("@/lib/catalog/category-ops")).runPendingOps(),
  },
  {
    key: "xml-feeds", label: "XML προμηθευτές: αυτόματη ενημέρωση, έλεγχος με SoftOne και εισαγωγή", schedule: { everyMin: 1 }, group: "xml-feeds", maxMin: 6, heavy: true,
    run: async () => {
      const [{ runChecks }, { drainAll }, { runAutoFeeds }] = await Promise.all([import("@/lib/catalog/xml-import/check"), import("@/lib/catalog/xml-import/queue"), import("@/lib/catalog/xml-import/auto")]);
      // αυτόματη ενημέρωση με το πρόγραμμα κάθε feed: λήψη → έλεγχος → (στο επόμενο πέρασμα) εφαρμογή στα υπάρχοντα
      const a = await runAutoFeeds();
      const c = await runChecks(120_000);
      const d = await drainAll(150_000);
      const auto = [a.started.length ? `Αυτόματη λήψη: ${a.started.join(", ")}` : null, a.applied.length ? `Εφαρμογή: ${a.applied.join(", ")}` : null, ...a.errors];
      const autoIdle = !a.started.length && !a.applied.length && !a.errors.length;
      return { ok: c.ok && d.ok && !a.errors.length, idle: autoIdle && !!c.idle && !!d.idle, message: [...auto, c.idle ? null : c.message, d.idle ? null : d.message].filter(Boolean).join(" · ") };
    },
  },
  {
    // shortcut: έως 40 κατηγορίες ανά βράδυ (κόστος Claude)· οι υπόλοιπες την επόμενη μέρα
    key: "advisor-guides", label: "Ερμής: εκπαίδευση σε νέες κατηγορίες και σε όσες άλλαξαν τα χαρακτηριστικά τους (οδηγοί αγοράς, διευκρινιστικές ερωτήσεις και μνήμη ειδικού για τα χαρακτηριστικά, με Claude)", schedule: { dailyAt: [4, 30] }, group: "advisor", maxMin: 30, heavy: true,
    run: async () => {
      const r = await (await import("@/lib/advisor/guides-build")).buildGuides({ limit: 40 });
      // μετά τους οδηγούς: οι διευκρινιστικές ερωτήσεις τους χρησιμοποιούν
      const c = await (await import("@/lib/advisor/clarify-build")).buildClarify({ limit: 60 });
      // τι σημαίνει κάθε χαρακτηριστικό και ποιοι συνδυασμοί του φτιάχνουν «προφίλ» (κλειδιά άλλαξαν → ξαναγράφεται)
      const e = await (await import("@/lib/advisor/expert-build")).buildExpert({ limit: 40 });
      const message = `${r.made} κατηγορίες εκπαιδεύτηκαν · ${r.kept} χωρίς αλλαγή${r.failed ? ` · ${r.failed} απέτυχαν` : ""}${r.pending ? ` · ${r.pending} αύριο` : ""} · ερωτήσεις: ${c.made} νέες${c.failed ? `, ${c.failed} απέτυχαν` : ""}${c.pending ? `, ${c.pending} αύριο` : ""} · μνήμη ειδικού: ${e.made} νέες${e.failed ? `, ${e.failed} απέτυχαν` : ""}${e.pending ? `, ${e.pending} αύριο` : ""}`;
      return { ok: !r.failed && !c.failed && !e.failed, message, idle: !r.made && !r.failed && !c.made && !c.failed && !e.made && !e.failed };
    },
  },
  {
    key: "competitor-kotsovolos", label: "Τιμές Κωτσόβολου (σύγκριση)", schedule: { dailyAt: [1, 0] }, group: "competitors", maxMin: 320, heavy: true,
    run: async (trigger) => (await import("@/lib/competitors/run")).runCompetitorJob(trigger),
  },
  {
    key: "b2b-stock-projection", label: "Απόθεμα συνεργατών → διαθεσιμότητα eshop (σκιώδης προβολή από τη μηχανή)", schedule: { everyMin: 15 }, group: "b2b-stock", maxMin: 15,
    run: async () => (await import("@/lib/partner-portal/projection")).projectAllPartners(),
  },
  {
    key: "b2b-stock-health", label: "Έλεγχος αποθέματος συνεργατών σε διάθεση (φρεσκάδα, καραντίνες) + email στο προσωπικό", schedule: { everyMin: 15 }, group: "b2b-stock", maxMin: 10,
    run: async () => (await import("@/lib/partner-portal/stock-health")).runStockHealth(),
  },
  {
    key: "b2b-restock", label: "Αυτόματη αναπλήρωση συνεργατών από τη μαμά εταιρία (προτάσεις/αιτήματα βάσει κανόνων & αποθέματος)", schedule: { dailyAt: [7, 0] }, group: "b2b-stock", maxMin: 15,
    run: async () => (await import("@/lib/partner-portal/auto-restock")).runAutoRestock(),
  },
  {
    key: "softone-suppliers", label: "Προμηθευτές SoftOne: επαφές και ποια προϊόντα δίνει ο καθένας (μόνο ανάγνωση)", schedule: { dailyAt: [4, 45] }, group: "softone-suppliers", maxMin: 10,
    run: async () => {
      const r = await (await import("@/lib/suppliers/softone")).syncSupplierLinks();
      return { ok: true, message: `${r.suppliers} προμηθευτές · ${r.newContacts} νέες επαφές · ${r.linked} από ${r.items} προϊόντα με προμηθευτή` };
    },
  },
  {
    key: "supplier-reminders", label: "Υπενθυμίσεις σε προμηθευτές που δεν έστειλαν ακόμη (Διαχείριση Προμηθειών)", schedule: { dailyAt: [9, 30] }, group: "supplier-reminders", maxMin: 10,
    run: async () => {
      await (await import("@/lib/suppliers/trials")).pruneTrials().catch((e) => console.error("[suppliers] prune", e)); // παλιές δοκιμές και αρχεία
      await (await import("@/lib/suppliers/photos")).prunePhotos().catch((e) => console.error("[suppliers] prune", e));
      return (await import("@/lib/suppliers/requests")).runSupplierReminders();
    },
  },
];

export const jobByKey = (key: string) => JOBS.find((j) => j.key === key);
