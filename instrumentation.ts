/** Ξεκινά μία φορά ανά Next.js server. Μόνο στο Node runtime — ο scheduler θέλει βάση και χρόνο ζωής διεργασίας. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const [{ startScheduler }, { startHealthLog }] = await Promise.all([import("@/lib/scheduler"), import("@/lib/health")]);
  startScheduler();
  startHealthLog();
}
