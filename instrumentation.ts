/** Ξεκινά μία φορά ανά Next.js server. Μόνο στο Node runtime — ο scheduler θέλει βάση και χρόνο ζωής διεργασίας. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const [{ startScheduler }, { startHealthLog }, sharp] = await Promise.all([import("@/lib/scheduler"), import("@/lib/health"), import("sharp")]);
  // Το sharp (libvips) κρατά δικιά του μνήμη έξω από το heap της JavaScript, και με τις προεπιλογές
  // μεγαλώνει χωρίς να επιστρέφει — φαίνεται ως rss που ανεβαίνει με σταθερό heap. Την περιορίζουμε ρητά.
  // shortcut: 64MB cache και ένα εργαλείο τη φορά· αν αργήσει η επεξεργασία εικόνων, ανέβασε το concurrency.
  sharp.default.cache({ memory: 64, files: 0, items: 64 });
  sharp.default.concurrency(1);
  startScheduler();
  startHealthLog();
}
