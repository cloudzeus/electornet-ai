import { monitorEventLoopDelay } from "node:perf_hooks";
import { runningJobs } from "@/lib/scheduler";
import { healthLine, stallLine } from "./health-core";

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
  const mem = () => { const m = process.memoryUsage(); return { rssMb: mb(m.rss), heapUsedMb: mb(m.heapUsed), heapTotalMb: mb(m.heapTotal), jobs: runningJobs() }; };
  setInterval(() => {
    console.log(healthLine({ ...mem(), lagP99: Math.round(h.percentile(99) / 1e6), lagMax: Math.round(h.max / 1e6) }, Date.now()));
    h.reset();
  }, 60_000).unref();
  // ο χρονοδιακόπτης του 1″ αργεί όσο ο server είναι παγωμένος: η διαφορά είναι η διάρκεια του παγώματος
  let last = Date.now();
  setInterval(() => {
    const now = Date.now(), stall = now - last - 1000;
    last = now;
    if (stall > 2000) console.warn(stallLine(stall, mem(), now));
  }, 1000).unref();
}
