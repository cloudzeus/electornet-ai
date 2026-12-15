import { monitorEventLoopDelay } from "node:perf_hooks";
import { runningJobs } from "@/lib/scheduler";
import { healthLine, stallLine, overMemory, memGuardLine } from "./health-core";

/**
 * Καταγραφή υγείας στα logs του server (Coolify): κάθε λεπτό μνήμη + καθυστέρηση του event loop + εργασίες scheduler που
 * τρέχουν, και αμέσως μόλις ο server ξεπαγώσει μετά από πάγωμα > 2″, με το τι έτρεχε. Μόνο ανάγνωση, κανένα δίκτυο/βάση.
 * Ενεργή στην παραγωγή· αλλού με `HEALTH_LOG=on`· `HEALTH_LOG=off` την κλείνει.
 */
const g = globalThis as unknown as { __euHealth?: boolean };
const mb = (b: number) => Math.round(b / 1048576);

export function startHealthLog() {
  const v = process.env.HEALTH_LOG;
  if (g.__euHealth || v === "off" || (v !== "on" && process.env.NODE_ENV !== "production")) return;
  g.__euHealth = true;
  const h = monitorEventLoopDelay({ resolution: 20 });
  h.enable();
  const mem = () => {
    const m = process.memoryUsage();
    // Η διαρροή δεν φαίνεται στο heap: χωρίζουμε buffers (external) από native μνήμη (rss − heap − buffers),
    // για να ξέρουμε αν φταίνε εικόνες/αρχεία ή το sharp/Prisma, αντί να μαντεύουμε.
    return { rssMb: mb(m.rss), heapUsedMb: mb(m.heapUsed), heapTotalMb: mb(m.heapTotal), externalMb: mb(m.external), nativeMb: Math.max(0, mb(m.rss - m.heapTotal - m.external)), jobs: runningJobs() };
  };
  // Δικλείδα: όριο μνήμης σε MB. Όταν ξεπεραστεί, ο server κλείνει και το Docker τον ξαναξεκινά,
  // πριν γεμίσει τόσο που να παγώσει (τότε δεν τρέχει πια ούτε αυτός ο έλεγχος). Κενό = μόνο καταγραφή.
  const limitMb = Number(process.env.HEALTH_MEM_LIMIT_MB) || 0;
  const started = Date.now();
  setInterval(() => {
    const m = mem();
    console.log(healthLine({ ...m, lagP99: Math.round(h.percentile(99) / 1e6), lagMax: Math.round(h.max / 1e6) }, Date.now()));
    h.reset();
    if (overMemory(m.rssMb, limitMb, Date.now() - started)) {
      console.error(memGuardLine(m.rssMb, limitMb));
      setTimeout(() => process.exit(1), 2000).unref(); // χρόνος να γραφτεί το log
    }
  }, 60_000).unref();
  // ο χρονοδιακόπτης του 1″ αργεί όσο ο server είναι παγωμένος: η διαφορά είναι η διάρκεια του παγώματος
  let last = Date.now();
  setInterval(() => {
    const now = Date.now(), stall = now - last - 1000;
    last = now;
    if (stall > 2000) console.warn(stallLine(stall, mem(), now));
  }, 1000).unref();
}
